import { EditorView } from '@codemirror/view'
import type { CodeLocation, LocationKind } from '@core/code-locations'
import { languageIdForFile, serverForFile } from '@core/lsp-servers'
import { appState } from '@/state/app-state-access'
import { invoke } from '@/services/client'
import { getActiveView, viewForBuffer } from './active-view'
import { docPathFacet } from './doc-context'
import { offsetToPosition, positionToOffset } from './lsp-position'
import { openPeek } from './peek'

const NOUN: Record<LocationKind, string> = {
  definition: 'definition',
  typeDefinition: 'type definition',
  sourceDefinition: 'source definition',
  implementation: 'implementation',
  references: 'reference'
}

/** The name the cursor is in, or just after. */
function symbolAt(view: EditorView): string {
  const word = view.state.wordAt(view.state.selection.main.head)
  return word ? view.state.sliceDoc(word.from, word.to) : 'this symbol'
}

/** Everything the server knows, or null after saying why there is nothing. */
async function find(view: EditorView, kind: LocationKind): Promise<CodeLocation[] | null> {
  const store = appState()
  const path = view.state.facet(docPathFacet)
  const server = path ? serverForFile(path) : null
  if (!path || !server) {
    store.showToast('Orrery has no language server for this kind of file', 'info')
    return null
  }
  const { line, character } = offsetToPosition(view.state, view.state.selection.main.head)
  let found: CodeLocation[] = []
  try {
    found = await invoke('lsp:locations', { path, line, character, kind })
  } catch {
    // Nothing found, and the reason is looked for below.
  }
  if (found.length > 0) return found

  // "No definition found" was all this said when there was no server to ask,
  // which reads as a fact about the code.
  const installed = await invoke('lsp:installed', undefined).catch(() => null)
  const language = languageIdForFile(path)
  if (installed && language && !installed[server.languageId]) {
    store.showToast(
      `${server.label} needs its language server. Install it with: ${server.install}`,
      'info'
    )
  } else {
    store.showToast(`No ${NOUN[kind]} found for ${symbolAt(view)}`, 'info')
  }
  return null
}

/** Go there when there is one place to go, and show the choice when there are several. */
export async function goTo(view: EditorView, kind: LocationKind): Promise<void> {
  const found = await find(view, kind)
  if (!found) return
  if (found.length === 1) await openLocation(found[0]!)
  else openPeek(view, title(kind, symbolAt(view), found.length), found, openLocation)
}

/** Show it under the line being read, without leaving the file. */
export async function peek(view: EditorView, kind: LocationKind): Promise<void> {
  const found = await find(view, kind)
  if (found) openPeek(view, title(kind, symbolAt(view), found.length), found, openLocation)
}

/** List every use in the side panel, where the list outlives the jump to one. */
export async function findAllReferences(view: EditorView): Promise<void> {
  const symbol = symbolAt(view)
  const found = await find(view, 'references')
  if (found) appState().showReferences({ symbol, locations: found })
}

function title(kind: LocationKind, symbol: string, count: number): string {
  const joiner = kind === 'references' ? 'to' : 'of'
  return `${count} ${NOUN[kind]}${count === 1 ? '' : 's'} ${joiner} ${symbol}`
}

interface Place {
  path: string
  line: number
  character: number
}

/** Where each jump was made from, so there is a way back. */
const trail: Place[] = []
const MAX_TRAIL = 50

export async function openLocation(target: Place): Promise<void> {
  const from = getActiveView()
  const path = from?.state.facet(docPathFacet)
  if (from && path) {
    trail.push({ path, ...offsetToPosition(from.state, from.state.selection.main.head) })
    if (trail.length > MAX_TRAIL) trail.shift()
  }
  await reveal(target)
}

export async function goBack(): Promise<void> {
  const last = trail.pop()
  if (last) await reveal(last)
  else appState().showToast('Nowhere to go back to', 'info')
}

async function reveal({ path, line, character }: Place): Promise<void> {
  await appState().openPaths([path])
  const id = Object.values(appState().buffers).find((b) => b.filePath === path)?.id
  if (!id) return
  // The pane mounts its view after the store updates, so the jump waits.
  await new Promise((resolve) => requestAnimationFrame(resolve))
  const view = viewForBuffer(id)
  if (!view) return
  const pos = positionToOffset(view.state, { line, character })
  view.dispatch({
    selection: { anchor: pos },
    effects: EditorView.scrollIntoView(pos, { y: 'center' })
  })
  view.focus()
}
