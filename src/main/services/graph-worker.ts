import { parentPort, workerData } from 'node:worker_threads'
import type { FileStamp } from '@core/fingerprint'
import { buildAnalysis } from './graph-build'

/** One graph, then gone. See `graph-thread.ts`. */
const { rootPath, stamps } = workerData as { rootPath: string; stamps: FileStamp[] }
void buildAnalysis(rootPath, stamps).then((analysis) => parentPort?.postMessage(analysis))
