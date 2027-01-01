import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { FileStamp } from '@core/fingerprint'
import { buildGraph, type GraphFile } from '@core/graph'
import { analyzeGraph } from '@core/metrics'
import type { GraphAnalysis } from '@shared/types'

const READ_CONCURRENCY = 32

/** Turns the files a walk found into the analysed graph. */
export type GraphBuilder = (rootPath: string, stamps: FileStamp[]) => Promise<GraphAnalysis>

/** `items.map(fn)`, with at most `limit` calls in flight, results in input order. */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index]!)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

/**
 * Read every file and analyse what they link to, on whichever thread calls it.
 *
 * Apart from `LinkScanner` so that a worker can load this and nothing else.
 */
export const buildAnalysis: GraphBuilder = async (rootPath, stamps) => {
  // Read several at a time, in walk order. One at a time left the thread pool
  // idle between files; all at once opens a descriptor per file and a vault
  // of 20,000 notes runs out of them.
  const read = await mapLimited(
    stamps,
    READ_CONCURRENCY,
    async (stamp): Promise<GraphFile | null> => {
      try {
        return {
          path: stamp.path,
          stem: path.basename(stamp.path).replace(/\.[^.]+$/, ''),
          content: await fs.readFile(stamp.path, 'utf-8'),
          mtimeMs: stamp.mtimeMs
        }
      } catch {
        return null // vanished between the walk and the read
      }
    }
  )
  const files = read.filter((file): file is GraphFile => file !== null)

  // One pass over the vault feeds both the graph and its analysis, so every
  // surface (graph, analytics view, note panel) reads the same numbers.
  return analyzeGraph(buildGraph(files, rootPath), { now: Date.now() })
}
