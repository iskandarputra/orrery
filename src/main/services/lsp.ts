import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { access, readFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { MessageDecoder, encodeMessage, type RpcMessage } from './lsp-protocol'
import {
  allServers,
  languageIdForFile,
  serverForFile,
  type ServerSource,
  type ServerSpec
} from '@core/lsp-servers'
import { locateServer, optionsFor } from './lsp-locate'
import { parseLocations, type CodeLocation, type LocationKind } from '@core/code-locations'
import { parseHover, type HoverBlock } from '@core/hover-content'
import type { DiagnosticsPayload, LspDiagnostic } from '@shared/types'

const SEVERITY: Record<number, LspDiagnostic['severity']> = {
  1: 'error',
  2: 'warning',
  3: 'info',
  4: 'hint'
}

interface RawDiagnostic {
  range: { start: { line: number; character: number }; end: { line: number; character: number } }
  severity?: number
  message: string
  source?: string
}

/** How long a server is kept once the last file it served is closed. */
const IDLE_MS = 2 * 60_000
/** The first start of a large project's server, on a busy machine. */
const START_TIMEOUT_MS = 20_000

/** A server that failed to start is remembered, so we do not retry per keystroke. */
type SessionState = 'starting' | 'ready' | 'failed'

/** How long to wait for an answer before giving the caller nothing. */

const REQUEST_TIMEOUT_MS = 5000
const METHOD_NOT_FOUND = -32601
/** Finding every use means loading the whole project, the first time it is asked. */
const LOCATIONS_TIMEOUT_MS = 30_000
const MAX_LOCATIONS = 2000
/** A minified file is one line, and a list shows the start of it. */
const MAX_LINE_LENGTH = 400
/**
 * A server can answer with thousands of completions; past a screenful they
 * cost IPC and rendering time to deliver something nobody scrolls to.
 */
const MAX_COMPLETIONS = 200

/** Requests that only announce something. */
const NOTED = new Set([
  'client/registerCapability',
  'client/unregisterCapability',
  'window/workDoneProgress/create'
])

class Session {
  readonly decoder = new MessageDecoder()
  /** In-flight requests by id, so a response can find who asked. */
  readonly pending = new Map<number, (result: unknown) => void>()
  proc: ChildProcessWithoutNullStreams | null = null
  state: SessionState = 'starting'
  nextId = 1
  /** Document versions, as the protocol requires them to increase per file. */
  readonly versions = new Map<string, number>()
  readonly open = new Set<string>()
  /** What the server was last told each open file says. */
  readonly texts = new Map<string, string>()
  /** Settles once it has answered `initialize`, or is not going to. */
  started: Promise<void> = Promise.resolve()
  idle: ReturnType<typeof setTimeout> | undefined

  constructor(
    readonly spec: ServerSpec,
    readonly root: string
  ) {}
}

function foldersOf({ root }: Session): { uri: string; name: string }[] {
  return [{ uri: uriOf(root), name: basename(root) }]
}

/**
 * Language servers, spoken to over stdio.
 *
 * One session per (server, workspace root): a server is expensive to start and
 * holds a whole project's analysis, so every file of a language in one vault
 * shares it.
 *
 * Nothing here is allowed to take the app down with it. A server that is not
 * installed, exits, crashes on start or writes nonsense leaves the editor
 * exactly as it was without it — highlighting, brackets and folding all still
 * work, because none of them come from here.
 */
export class LspService {
  private readonly sessions = new Map<string, Session>()
  /** Project folder by file folder and server, so it is looked for once. */
  private readonly roots = new Map<string, string>()

  constructor(
    private readonly onDiagnostics: (payload: DiagnosticsPayload) => void,
    private readonly idleMs = IDLE_MS
  ) {}

  /** Where each known server would come from, looked up afresh. */
  async installed(): Promise<Record<string, ServerSource>> {
    // One that was missing may have been installed since, and is worth another go.
    for (const [key, session] of this.sessions) {
      if (session.state === 'failed') this.sessions.delete(key)
    }
    const out: Record<string, ServerSource> = {}
    await Promise.all(
      allServers().map(async (s) => {
        out[s.id] = (await locateServer(s))?.source ?? 'missing'
      })
    )
    return out
  }

  /** Tell the server a file is open, starting it if this is the first one. */
  async openDocument(path: string, text: string): Promise<void> {
    const session = await this.sessionFor(path)
    if (!session) return
    clearTimeout(session.idle)
    // Before the wait, so that what is typed during it is what gets sent.
    session.texts.set(path, text)
    await session.started
    const current = session.texts.get(path)
    if (session.state !== 'ready' || current === undefined) return
    const languageId = languageIdForFile(path) ?? 'plaintext'
    session.versions.set(path, 1)
    session.open.add(path)
    this.notify(session, 'textDocument/didOpen', {
      textDocument: { uri: uriOf(path), languageId, version: 1, text: current }
    })
  }

  /** Full-text sync: simple, and correct for a file the size of a source file. */
  async changeDocument(path: string, text: string): Promise<void> {
    const session = this.sessions.get(this.keyFor(path) ?? '')
    if (session?.state === 'starting' && session.texts.has(path)) session.texts.set(path, text)
    if (!session || session.state !== 'ready' || !session.open.has(path)) return
    const version = (session.versions.get(path) ?? 1) + 1
    session.versions.set(path, version)
    session.texts.set(path, text)
    this.notify(session, 'textDocument/didChange', {
      textDocument: { uri: uriOf(path), version },
      contentChanges: [{ text }]
    })
  }

  closeDocument(path: string): void {
    const session = this.sessions.get(this.keyFor(path) ?? '')
    if (!session) return
    session.texts.delete(path)
    if (!session.open.delete(path)) return
    session.versions.delete(path)
    this.notify(session, 'textDocument/didClose', { textDocument: { uri: uriOf(path) } })
    // Each holds a whole project in memory, and nothing else would stop it.
    if (session.texts.size === 0) {
      session.idle = setTimeout(() => session.proc?.kill(), this.idleMs)
      session.idle.unref()
    }
  }

  /** How many servers there are, for the test that they do not pile up. */
  running(): number {
    return this.sessions.size
  }

  /** Stop every server. Called on quit. */
  shutdown(): void {
    for (const session of this.sessions.values()) {
      try {
        session.proc?.kill()
      } catch {
        // Quitting anyway.
      }
    }
    this.sessions.clear()
  }

  private keyFor(path: string): string | null {
    const spec = serverForFile(path)
    if (!spec) return null
    const own = dirname(path)
    return `${spec.command}::${this.roots.get(own + spec.command) ?? own}`
  }

  private async sessionFor(path: string): Promise<Session | null> {
    const spec = serverForFile(path)
    if (!spec) return null
    const root = await this.rootFor(path, spec)
    const key = `${spec.command}::${root}`
    const existing = this.sessions.get(key)
    if (existing) return existing

    const session = new Session(spec, root)
    // Remembered before it has started, and when it cannot be: the next file
    // waits for this one rather than starting another.
    this.sessions.set(key, session)
    session.started = this.start(session, key).catch(() => {
      session.state = 'failed'
    })
    return session
  }

  private async start(session: Session, key: string): Promise<void> {
    const launch = await locateServer(session.spec)
    if (!launch) {
      session.state = 'failed'
      return
    }
    const { command, args, env } = launch
    const proc = spawn(command, args, { cwd: session.root, stdio: 'pipe', env })
    session.proc = proc
    // A child that dies mid-write closes the pipe under us, and Node reports
    // that as an `error` event on the stream rather than as a throw from
    // `write`. Unheard, it is an unhandled `error` on an EventEmitter and it
    // takes the whole main process down. The `try/catch` at the write site
    // cannot see it, and the `writable` check only narrows the window.
    proc.stdin.on('error', () => {})
    proc.stdout.on('data', (chunk: Buffer) => this.receive(session, chunk))
    // A server's stderr is its own business; draining it stops the pipe
    // filling and blocking the server.
    proc.stderr.resume()
    const gone = (): void => {
      session.state = 'failed'
      // Nobody is going to answer these now.
      for (const settle of [...session.pending.values()]) settle(null)
      session.pending.clear()
    }
    proc.on('error', gone)
    proc.on('exit', () => {
      gone()
      if (this.sessions.get(key) === session) this.sessions.delete(key)
    })

    // Waited for, though not for ever. A file announced before the answer was
    // dropped by servers that do real work first, as the TypeScript one does.
    const answer = await this.ask(
      session,
      'initialize',
      {
        processId: process.pid,
        rootUri: uriOf(session.root),
        workspaceFolders: foldersOf(session),
        initializationOptions: optionsFor(session.spec),
        capabilities: {
          workspace: { configuration: true },
          textDocument: {
            synchronization: { dynamicRegistration: false },
            publishDiagnostics: { relatedInformation: false },
            // Pyright sends a signature with nothing to say it is code unless
            // it is told that markdown can be read.
            hover: { contentFormat: ['markdown', 'plaintext'] },
            definition: { linkSupport: true },
            typeDefinition: { linkSupport: true },
            implementation: { linkSupport: true },
            references: {}
          }
        }
      },
      START_TIMEOUT_MS
    )
    if (answer === null) {
      session.state = 'failed'
      proc.kill()
      return
    }
    session.state = 'ready'
    this.notify(session, 'initialized', {})
    // The YAML server fetches schemas itself unless it is told that we will.
    this.notify(session, 'yaml/registerContentRequest', {})
    this.notify(session, 'workspace/didChangeConfiguration', {
      settings: session.spec.settings ?? {}
    })
  }

  private receive(session: Session, chunk: Buffer): void {
    for (const message of session.decoder.push(chunk)) {
      // A response to something we asked. An error reply resolves to nothing
      // rather than rejecting: every caller's fallback is "show nothing", and
      // a server is entitled to not know an answer.
      if (message.id !== undefined && message.method === undefined) {
        const settle = session.pending.get(Number(message.id))
        if (settle) {
          session.pending.delete(Number(message.id))
          settle(message.error ? null : message.result)
        }
        continue
      }
      // Something it asks of us. Left unanswered, a server waits: the YAML one
      // never learnt its settings and went by its defaults.
      if (message.id !== undefined) {
        this.send(session, { jsonrpc: '2.0', id: message.id, ...this.answer(session, message) })
        continue
      }
      if (message.method === 'textDocument/publishDiagnostics') {
        const params = message.params as { uri?: string; diagnostics?: RawDiagnostic[] } | undefined
        if (!params?.uri) continue
        this.onDiagnostics({
          path: pathOf(params.uri),
          diagnostics: (params.diagnostics ?? []).map(flatten)
        })
      }
    }
  }

  /**
   * Settings, where the project is, and a nod to what only tells us something.
   *
   * A refusal is not harmless: the Prisma server takes one as a crash. What is
   * still refused is anything that acts, and the contents of an address, which
   * is how the JSON and YAML servers ask for a schema named in a file.
   */
  private answer(session: Session, message: RpcMessage): Partial<RpcMessage> {
    if (message.method === 'workspace/workspaceFolders') return { result: foldersOf(session) }
    if (NOTED.has(message.method ?? '')) return { result: null }
    if (message.method !== 'workspace/configuration') {
      return { error: { code: METHOD_NOT_FOUND, message: 'Not supported' } }
    }
    const { items = [] } = (message.params ?? {}) as { items?: { section?: string }[] }
    return { result: items.map(({ section }) => session.spec.settings?.[section ?? ''] ?? null) }
  }

  private send(session: Session, message: RpcMessage): void {
    if (!session.proc?.stdin.writable) return
    try {
      session.proc.stdin.write(encodeMessage(message))
    } catch {
      session.state = 'failed'
    }
  }

  private notify(session: Session, method: string, params: unknown): void {
    this.send(session, { jsonrpc: '2.0', method, params })
  }

  /**
   * Ask, and wait for the answer.
   *
   * Always settles: a server that never replies resolves to null on a timeout
   * rather than leaving a promise — and the pending entry is dropped, so a very
   * late reply cannot resolve something nobody is waiting for any more.
   */
  private ask(
    session: Session,
    method: string,
    params: unknown,
    timeout = REQUEST_TIMEOUT_MS
  ): Promise<unknown> {
    if (!session.proc?.stdin.writable) return Promise.resolve(null)
    const id = session.nextId++
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        session.pending.delete(id)
        resolve(null)
      }, timeout)
      session.pending.set(id, (result) => {
        clearTimeout(timer)
        resolve(result)
      })
      this.send(session, { jsonrpc: '2.0', id, method, params })
    })
  }

  /** Documentation for the symbol at a position. Empty when nothing is known. */
  async hover(path: string, line: number, character: number): Promise<HoverBlock[]> {
    const session = this.sessions.get(this.keyFor(path) ?? '')
    if (!session || session.state !== 'ready') return []
    const result = (await this.ask(session, 'textDocument/hover', {
      textDocument: { uri: uriOf(path) },
      position: { line, character }
    })) as { contents?: unknown } | null
    return parseHover(result?.contents)
  }

  /** Completions at a position. Empty when the server has nothing to offer. */
  async complete(
    path: string,
    line: number,
    character: number
  ): Promise<{ label: string; detail?: string; kind?: number }[]> {
    const session = this.sessions.get(this.keyFor(path) ?? '')
    if (!session || session.state !== 'ready') return []
    const result = await this.ask(session, 'textDocument/completion', {
      textDocument: { uri: uriOf(path) },
      position: { line, character },
      context: { triggerKind: 1 }
    })
    // The response is either a bare list or a CompletionList wrapping one.
    const items = Array.isArray(result)
      ? result
      : ((result as { items?: unknown[] } | null)?.items ?? [])
    return items.slice(0, MAX_COMPLETIONS).flatMap((raw) => {
      const item = raw as { label?: unknown; detail?: unknown; kind?: unknown }
      if (typeof item.label !== 'string' || !item.label) return []
      return [
        {
          label: item.label,
          ...(typeof item.detail === 'string' ? { detail: item.detail } : {}),
          ...(typeof item.kind === 'number' ? { kind: item.kind } : {})
        }
      ]
    })
  }

  /** Where a symbol is defined, implemented or used, as far as the server knows. */
  async locations(
    kind: LocationKind,
    path: string,
    line: number,
    character: number
  ): Promise<CodeLocation[]> {
    const session = this.sessions.get(this.keyFor(path) ?? '')
    if (!session || session.state !== 'ready') return []
    const at = { textDocument: { uri: uriOf(path) }, position: { line, character } }
    const result =
      kind === 'sourceDefinition'
        ? // Not in the protocol. The TypeScript server has it as a command, for
          // going to the code behind a `.d.ts`; the others have no such thing.
          await this.ask(
            session,
            'workspace/executeCommand',
            {
              command: '_typescript.goToSourceDefinition',
              arguments: [at.textDocument.uri, at.position]
            },
            LOCATIONS_TIMEOUT_MS
          )
        : await this.ask(
            session,
            `textDocument/${kind}`,
            kind === 'references' ? { ...at, context: { includeDeclaration: true } } : at,
            LOCATIONS_TIMEOUT_MS
          )
    const found = parseLocations(result).slice(0, MAX_LOCATIONS)
    // No source to be had, as for anything built into Node. The declaration is
    // the next best place, and the one VS Code goes to.
    if (kind === 'sourceDefinition' && found.length === 0) {
      return this.locations('definition', path, line, character)
    }

    // The line each one is on, from what the server was last told when the file
    // is open, and from disk when it is not. Each file is read once.
    const files = new Map<string, Promise<string[]>>()
    const linesOf = (file: string): Promise<string[]> => {
      let lines = files.get(file)
      if (!lines) {
        const known = session.texts.get(file)
        lines = (
          known !== undefined ? Promise.resolve(known) : readFile(file, 'utf-8').catch(() => '')
        ).then((text) => text.split(/\r?\n/))
        files.set(file, lines)
      }
      return lines
    }
    return Promise.all(
      found.map(async ({ uri, ...place }) => {
        const file = pathOf(uri)
        const text = (await linesOf(file))[place.line] ?? ''
        return { path: file, ...place, text: text.slice(0, MAX_LINE_LENGTH) }
      })
    )
  }

  /**
   * The project a file belongs to: the nearest folder above it with one of the
   * language's own project files in it, and its own folder when there is none.
   *
   * It used to be the file's folder always. That started a server for every
   * folder, each knowing one corner of the project, so asking where something
   * is used found only the uses nearby.
   */
  private async rootFor(path: string, spec: ServerSpec): Promise<string> {
    const own = dirname(path)
    const known = this.roots.get(own + spec.command)
    if (known) return known
    let root = own
    for (let dir = own; ; dir = dirname(dir)) {
      const marked = await Promise.all(
        spec.rootMarkers.map((name) =>
          access(join(dir, name)).then(
            () => true,
            () => false
          )
        )
      )
      if (marked.includes(true)) {
        root = dir
        break
      }
      if (dirname(dir) === dir) break
    }
    this.roots.set(own + spec.command, root)
    return root
  }
}

function flatten(d: RawDiagnostic): LspDiagnostic {
  return {
    startLine: d.range.start.line,
    startChar: d.range.start.character,
    endLine: d.range.end.line,
    endChar: d.range.end.character,
    severity: SEVERITY[d.severity ?? 1] ?? 'error',
    message: d.message,
    ...(d.source ? { source: d.source } : {})
  }
}

function uriOf(path: string): string {
  return pathToFileURL(path).toString()
}

function pathOf(uri: string): string {
  try {
    return decodeURIComponent(new URL(uri).pathname)
  } catch {
    return uri
  }
}
