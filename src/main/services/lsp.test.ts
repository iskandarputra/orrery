import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { LspService } from './lsp'

/** The client against a real process, found on PATH as a real server is. */
let dir: string
let project: string
let log: string
let lsp: LspService
const path = process.env['PATH']

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'orrery-lsp-unit-'))
  const bin = join(dir, 'bin')
  project = join(dir, 'project')
  mkdirSync(bin)
  mkdirSync(join(project, 'src', 'deep'), { recursive: true })
  mkdirSync(join(dir, 'loose'))
  writeFileSync(join(project, 'tsconfig.json'), '{}')
  writeFileSync(join(project, 'src', 'target.ts'), 'export const target = 1\n')
  writeFileSync(join(project, 'src', 'deep', 'target.ts'), 'export const deeper = 1\n')
  log = join(dir, 'requests.log')
  const shim = join(bin, 'typescript-language-server')
  writeFileSync(shim, `#!/bin/sh\nexec node ${resolve('e2e/fixtures/stub-language-server.mjs')}\n`)
  chmodSync(shim, 0o755)
  vi.stubEnv('PATH', `${bin}:${path ?? ''}`)
  vi.stubEnv('ORRERY_STUB_LSP_LOG', log)
  lsp = new LspService(() => {})
})

afterAll(() => {
  lsp.shutdown()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

const roots = async (): Promise<string[]> => {
  const { readFile } = await import('node:fs/promises')
  const text = await readFile(log, 'utf-8').catch(() => '')
  return text
    .split('\n')
    .filter((l) => l.startsWith('initialize '))
    .map((l) => l.slice('initialize '.length))
}

describe.skipIf(process.platform === 'win32')('LspService', () => {
  it('runs one server for a project, started at the top of it', async () => {
    await lsp.openDocument(join(project, 'src', 'a.ts'), 'const a = 1\n')
    await lsp.openDocument(join(project, 'src', 'deep', 'b.ts'), 'const b = 1\n')
    await vi.waitFor(async () => expect(await roots()).toHaveLength(1), { timeout: 5000 })
    await lsp.openDocument(join(dir, 'loose', 'c.ts'), 'const c = 1\n')
    await vi.waitFor(async () => expect(await roots()).toHaveLength(2), { timeout: 5000 })
    expect((await roots()).map((r) => r.replace('file://', ''))).toEqual([
      project,
      join(dir, 'loose')
    ])
  })

  it('gives each place with the line it is on', async () => {
    const file = join(project, 'src', 'a.ts')
    const found = await lsp.locations('references', file, 0, 6)
    expect(found).toEqual([
      // From what the server was told, since `a.ts` is open and not on disk.
      { path: file, line: 0, character: 6, endCharacter: 7, text: 'const a = 1' },
      {
        path: join(project, 'src', 'target.ts'),
        line: 0,
        character: 13,
        endCharacter: 19,
        text: 'export const target = 1'
      }
    ])
  })

  it.each(['definition', 'typeDefinition', 'sourceDefinition', 'implementation'] as const)(
    'asks for the %s',
    async (kind) => {
      const found = await lsp.locations(kind, join(project, 'src', 'a.ts'), 0, 6)
      expect(found.map((l) => l.path)).toContain(join(project, 'src', 'target.ts'))
    }
  )

  it('has nothing to say about a file it was never shown', async () => {
    expect(await lsp.locations('definition', join(dir, 'elsewhere.py'), 0, 0)).toEqual([])
  })

  // The Prisma server takes a refusal of the first as a crash, and the AWK one
  // of the second. The last acts on files, so it is refused.
  it('answers what a server asks on starting, and refuses what would act', async () => {
    const replies = join(dir, 'replies.log')
    const script = join(dir, 'asks.cjs')
    writeFileSync(
      script,
      `const fs = require('fs')
      const send = (m) => {
        const s = JSON.stringify({ jsonrpc: '2.0', ...m })
        process.stdout.write('Content-Length: ' + Buffer.byteLength(s) + '\\r\\n\\r\\n' + s)
      }
      const asked = ['client/registerCapability', 'workspace/workspaceFolders', 'workspace/applyEdit']
      process.stdin.on('data', (chunk) => {
        for (const part of String(chunk).split(/Content-Length: \\d+\\r\\n\\r\\n/).filter(Boolean)) {
          const m = JSON.parse(part)
          if (m.method === 'initialize') {
            send({ id: m.id, result: { capabilities: {} } })
            asked.forEach((method, i) => send({ id: 'q' + i, method }))
          } else if (m.id) fs.appendFileSync(${JSON.stringify(replies)}, part + '\\n')
        }
      })`
    )
    const shim = join(dir, 'bin', 'pls')
    writeFileSync(shim, `#!/bin/sh\nexec node ${script}\n`, { mode: 0o755 })
    await lsp.openDocument(join(dir, 'loose', 'a.pl'), 'print 1;\n')
    const answers = await vi.waitFor(
      () => {
        const lines = readFileSync(replies, 'utf-8').trim().split('\n')
        expect(lines).toHaveLength(3)
        return lines.map((line) => JSON.parse(line) as Record<string, unknown>)
      },
      { timeout: 5000 }
    )
    expect(answers[0]).toMatchObject({ id: 'q0', result: null })
    expect(answers[1]).toMatchObject({ id: 'q1', result: [{ name: 'loose' }] })
    expect(answers[2]).toMatchObject({ id: 'q2', error: { code: -32601 } })
  })
})
