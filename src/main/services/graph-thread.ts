import { Worker } from 'node:worker_threads'
import type { GraphAnalysis } from '@shared/types'
import { buildAnalysis, type GraphBuilder } from './graph-build'

/**
 * Builds the graph on a thread of its own.
 *
 * In main it was 380ms of a 3,600 file vault with every window frozen: nothing
 * is typed, scrolled or saved while main is busy. It gets longer with the
 * vault, and it happens again after each edit the map or the backlinks panel
 * asks about.
 *
 * A thread per build rather than one kept waiting. Every note in the vault is
 * in memory while it runs, and ending the thread is what gives that back.
 *
 * A thread that cannot start or dies falls back to building here: slower, and
 * the right answer.
 */
export function graphOnThread(workerPath: string): GraphBuilder {
  return async (rootPath, stamps) => {
    try {
      return await new Promise<GraphAnalysis>((resolve, reject) => {
        const worker = new Worker(workerPath, { workerData: { rootPath, stamps } })
        worker.once('message', resolve)
        worker.once('error', reject)
        // After a message this rejects a promise already settled, which is nothing.
        worker.once('exit', (code) => reject(new Error(`graph thread exited with ${code}`)))
      })
    } catch (err) {
      console.error('Graph thread failed, building in main:', err)
      return buildAnalysis(rootPath, stamps)
    }
  }
}
