import { selectAll } from '@codemirror/commands'
import { applyInlineFormat, insertSnippet } from '@/editor/format-helpers'
import { getActiveView } from '@/editor/active-view'
import { appState } from '@/state/app-state-access'
import { invoke } from '@/services/client'
import { serverForFile } from '@core/lsp-servers'
import { formatShortcut, shortcutFor } from '@shared/shortcuts'
import { docPathFacet } from '@/editor/doc-context'
import type { EditorMenuActions, MenuPlace } from './editor-menu'

/**
 * What the editor's context menu actually does. Clipboard actions go through
 * `execCommand` because the selection lives in a contenteditable the browser
 * already owns — routing them through the clipboard API would need permissions
 * and lose the editor's own undo grouping.
 */
export function editorMenuActions(
  run: (commandId: string) => void,
  place: MenuPlace
): EditorMenuActions {
  return {
    cut: () => document.execCommand('cut'),
    copy: () => document.execCommand('copy'),
    paste: () => document.execCommand('paste'),
    selectAll: () => {
      const view = getActiveView()
      // In a search box this selected the whole note behind it.
      if (place.kind === 'field') document.execCommand('selectAll')
      else if (view) {
        selectAll(view)
        view.focus()
      }
    },
    format: (marker) => applyInlineFormat(marker),
    insertLink: () => {
      const view = getActiveView()
      const selected = view
        ? view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to)
        : ''
      // Caret lands inside the target, which is what you still have to fill in.
      insertSnippet(`[${selected}]()`, selected.length + 3)
    },
    searchVault: (query) => appState().searchVaultFor(query),
    command: run,
    correctSpelling: (word) => void invoke('editor:replaceMisspelling', { word })
  }
}

/** What was clicked. The browser has already put the cursor there. */
export function menuPlaceAt(target: Element | null): MenuPlace {
  const view = getActiveView()
  const { activeId, buffers, annotationsOn, settings } = appState()
  const kind = activeId ? buffers[activeId]?.kind : undefined
  // The scroller and not the whole editor, whose find bar is a field.
  if (!view || !target || !view.scrollDOM.contains(target)) return { kind: 'field' }
  if (kind === 'markdown') return { kind: 'note' }
  if (kind !== 'code') return { kind: 'field' }

  const path = view.state.facet(docPathFacet)
  const server = path ? serverForFile(path) : null
  return {
    kind: 'code',
    lookUp: server !== null,
    sourceDefinition: server?.id === 'typescript',
    annotationsOn,
    keys: (id) => {
      const keys = shortcutFor(id, settings.keybindings)
      return keys && formatShortcut(keys)
    }
  }
}
