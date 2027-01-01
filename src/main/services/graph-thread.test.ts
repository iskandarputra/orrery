import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileStamp } from '@core/fingerprint'
import { graphOnThread } from './graph-thread'

/**
 * The real worker is bundled, so it is the e2e suite that runs it. These cover
 * the seam: what a thread answers is what the caller gets, and a thread that
 * does not answer costs time rather than the graph.
 */
describe('graphOnThread', () => {
  let dir: string
  let stamps: FileStamp[]

  const worker = (source: string): string => {
    const path = join(dir, 'worker.mjs')
    writeFileSync(path, source)
    return path
  }

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'orrery-thread-'))
    const note = join(dir, 'A.md')
    writeFileSync(note, 'to [[B]]')
    const { mtimeMs, size } = statSync(note)
    stamps = [{ path: note, mtimeMs, size }]
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    rmSync(dir, { recursive: true, force: true })
  })

  it('hands the thread the vault and returns what it posts', async () => {
    const path = worker(
      `import { parentPort, workerData } from 'node:worker_threads'
       parentPort.postMessage({ root: workerData.rootPath, files: workerData.stamps.length })`
    )
    expect(await graphOnThread(path)('/vault', stamps)).toEqual({ root: '/vault', files: 1 })
    expect(console.error).not.toHaveBeenCalled()
  })

  it.each([
    ['throws', `throw new Error('boom')`],
    ['exits without answering', `process.exit(0)`]
  ])('builds the graph here when the thread %s', async (_how, source) => {
    const analysis = await graphOnThread(worker(source))(dir, stamps)
    expect(analysis.edges).toHaveLength(1)
    expect(console.error).toHaveBeenCalled()
  })

  it('builds the graph here when there is no worker to start', async () => {
    const analysis = await graphOnThread(join(dir, 'missing.mjs'))(dir, stamps)
    expect(analysis.edges).toHaveLength(1)
  })
})
