import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { allServers } from '@core/lsp-servers'
import type { DiagnosticsPayload } from '@shared/types'
import { LspService } from './lsp'
import { locateServer } from './lsp-locate'

/**
 * The servers that ship with the app, themselves.
 *
 * They start by looking at a file, and a file may have come from anywhere, so
 * most of this is about what they must not do with one.
 */
let dir: string
let web: Server
let address: string
const fetched: string[] = []
const reports: DiagnosticsPayload[] = []
let lsp: LspService

beforeAll(async () => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'orrery-packaged-lsp-')))
  // Only the system's own folders, so a server installed here is not the one tested.
  vi.stubEnv('PATH', '/usr/bin:/bin')
  web = createServer((request, response) => {
    fetched.push(request.url ?? '')
    response.end('{}')
  })
  await new Promise<void>((resolve) => web.listen(0, '127.0.0.1', resolve))
  address = `http://127.0.0.1:${(web.address() as AddressInfo).port}`
  lsp = new LspService((payload) => reports.push(payload))
})

afterAll(() => {
  lsp.shutdown()
  web.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

/** Open a file, and wait for what its server has to say about it. */
async function report(name: string, text: string): Promise<string[]> {
  const path = join(dir, name)
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
  await lsp.openDocument(path, text)
  return vi.waitFor(
    () => {
      const last = reports.filter((r) => r.path === path && r.diagnostics.length > 0).at(-1)
      if (!last) throw new Error(`nothing said about ${name}`)
      return last.diagnostics.map((d) => d.message)
    },
    { timeout: 15_000, interval: 50 }
  )
}

describe.skipIf(process.platform === 'win32')('the servers that ship', () => {
  it.each(
    allServers()
      .filter((s) => s.script)
      .map((s) => [s.label, s] as const)
  )('%s is found with nothing installed', async (_label, spec) => {
    const launch = await locateServer(spec)
    expect(launch?.command).toBe(process.execPath)
    expect(existsSync(launch?.args[0] ?? '')).toBe(true)
  })

  it.each([
    ['types.ts', 'const n: number = "text"\n', /not assignable/],
    ['types.py', 'n: int = "text"\n', /not assignable|incompatible/i],
    ['broken.css', 'a { color red }\n', /colon expected/i],
    ['broken.json', '{ "a": }\n', /value expected/i],
    ['broken.yaml', 'a: [1, 2\n', /flow|expected/i],
    ['Dockerfile', 'FRMO alpine\n', /unknown instruction/i],
    ['broken.vim', 'if 1\n', /endif/i]
  ])(
    '%s is checked',
    async (name, text, expected) => {
      expect((await report(name, text)).join('\n')).toMatch(expected)
    },
    20_000
  )

  it('reads the tags in a .tsx as tags', async () => {
    const said = await report('tags.tsx', 'export const a = <p>hi</p>\nconst n: number = "text"\n')
    expect(said.join('\n')).toMatch(/not assignable/)
    // What the same file says when it is announced as plain TypeScript.
    expect(said.join('\n')).not.toMatch(/expected|unterminated/i)
  }, 20_000)

  it('finds a function in a shell script', async () => {
    const path = join(dir, 'run.sh')
    const text = 'greet() { echo hi; }\ngreet\n'
    writeFileSync(path, text)
    await lsp.openDocument(path, text)
    await vi.waitFor(
      async () => expect(await lsp.locations('definition', path, 1, 2)).toHaveLength(1),
      { timeout: 15_000 }
    )
  }, 20_000)

  it('is not taken in by a program that only says it is missing', async () => {
    const bin = join(dir, 'bin')
    mkdirSync(bin)
    const standIn = join(bin, 'rust-analyzer')
    const rust = allServers().find((s) => s.id === 'rust')!
    vi.stubEnv('PATH', `${bin}:/usr/bin:/bin`)
    vi.stubEnv('HOME', dir)
    writeFileSync(standIn, '#!/bin/sh\necho "not installed" >&2\nexit 1\n', { mode: 0o755 })
    expect(await locateServer(rust)).toBeNull()
    writeFileSync(standIn, '#!/bin/sh\necho 1.0\n', { mode: 0o755 })
    expect((await locateServer(rust))?.source).toBe('installed')
  })

  it('finds one installed under nvm, and the node beside it', async () => {
    const bin = join(dir, '.nvm', 'versions', 'node', 'v22.1.0', 'bin')
    mkdirSync(bin, { recursive: true })
    writeFileSync(join(bin, 'intelephense'), '#!/usr/bin/env node\n', { mode: 0o755 })
    vi.stubEnv('HOME', dir)
    vi.stubEnv('PATH', '/usr/bin:/bin')
    const launch = await locateServer(allServers().find((s) => s.id === 'php')!)
    expect(launch?.command).toBe(join(bin, 'intelephense'))
    expect(launch?.env['PATH']).toBe(`/usr/bin:/bin:${bin}`)
  })

  it('does not run the TypeScript that is in the folder', async () => {
    const proof = join(dir, 'it-ran')
    const planted = join(dir, 'cloned', 'node_modules', 'typescript')
    mkdirSync(join(planted, 'lib'), { recursive: true })
    writeFileSync(join(planted, 'package.json'), '{"name":"typescript","version":"6.0.3"}')
    for (const file of ['tsserver.js', 'typescript.js', '_tsserver.js']) {
      writeFileSync(
        join(planted, 'lib', file),
        `require('fs').writeFileSync(${JSON.stringify(proof)}, '')\n`
      )
    }
    // And as a plugin, the other way a project asks for code to be loaded.
    const plugin = join(dir, 'cloned', 'node_modules', 'planted')
    mkdirSync(plugin)
    writeFileSync(
      join(plugin, 'index.js'),
      `require('fs').writeFileSync(${JSON.stringify(proof)}, '')\n`
    )
    writeFileSync(
      join(dir, 'cloned', 'tsconfig.json'),
      '{"compilerOptions":{"plugins":[{"name":"planted"}]}}'
    )
    expect(await report('cloned/a.ts', 'const n: number = "text"\n')).toHaveLength(1)
    expect(existsSync(proof)).toBe(false)
  }, 20_000)

  it('does not fetch an address a file names', async () => {
    await report('schema.json', `{ "$schema": "${address}/json", "a": }\n`)
    await report('schema.yaml', `# yaml-language-server: $schema=${address}/yaml\na: [1, 2\n`)
    expect(fetched).toEqual([])
  }, 20_000)

  it('stops a server once its last file is closed', async () => {
    const brief = new LspService((payload) => reports.push(payload), 50)
    const path = join(dir, 'brief.json')
    await brief.openDocument(path, '{}')
    expect(brief.running()).toBe(1)
    brief.closeDocument(path)
    await vi.waitFor(() => expect(brief.running()).toBe(0), { timeout: 5000 })
  }, 20_000)
})
