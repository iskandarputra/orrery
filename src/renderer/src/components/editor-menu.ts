import type { EditorContextRequest } from '@shared/ipc'
import type { MenuItem } from './context-menu/context-menu'

/** Longest selection shown inside the "Search vault for…" label. */
const SEARCH_LABEL_CHARS = 28

export interface EditorMenuActions {
  cut(): void
  copy(): void
  paste(): void
  selectAll(): void
  /** Wrap the selection in a markdown marker, e.g. `**` or `_`. */
  format(marker: string): void
  insertLink(): void
  searchVault(query: string): void
  correctSpelling(word: string): void
  /** Run a command by id. */
  command(id: string): void
}

/**
 * What was clicked on. A `field` is any other place text can be: the search
 * box, a commit message, the terminal. Nothing about the document applies there.
 */
export type MenuPlace = { kind: 'note' } | { kind: 'field' } | CodeContext

export interface CodeContext {
  kind: 'code'
  /** Whether anything can be asked about a name in this language. */
  lookUp: boolean
  /** Whether the language's server can tell a declaration from its source. */
  sourceDefinition: boolean
  annotationsOn: boolean
  /** The keys for a command, as printed on a keyboard. */
  keys(id: string): string | undefined
}

/**
 * The right-click menu for the editor, as data.
 *
 * Built from the params Electron reports for the click, so the menu reflects
 * what is actually there: no paste where nothing can be typed, no formatting
 * without a selection, and the spellchecker's suggestions at the top where a
 * flagged word is what the user right-clicked to fix.
 */
export function buildEditorMenu(
  request: EditorContextRequest,
  actions: EditorMenuActions,
  place: MenuPlace
): MenuItem[] {
  const items: MenuItem[] = []
  const selection = request.selectionText.trim()

  if (request.misspelledWord) {
    if (request.dictionarySuggestions.length > 0) {
      for (const suggestion of request.dictionarySuggestions) {
        items.push({ label: suggestion, onSelect: () => actions.correctSpelling(suggestion) })
      }
    } else {
      items.push({ label: 'No suggestions', disabled: true, onSelect: () => {} })
    }
    items.push({ separator: true })
  }

  const code = place.kind === 'code' ? place : null
  if (code) {
    const command = (label: string, id: string): MenuItem => {
      const hint = code.keys(id)
      return { label, ...(hint ? { hint } : {}), onSelect: () => actions.command(id) }
    }
    items.push(
      ...(code.lookUp
        ? ([
            command('Go to definition', 'code.goToDefinition'),
            command('Go to type definition', 'code.goToTypeDefinition'),
            ...(code.sourceDefinition
              ? [command('Go to source definition', 'code.goToSourceDefinition')]
              : []),
            command('Go to implementations', 'code.goToImplementation'),
            { separator: true },
            command('Peek definition', 'code.peekDefinition'),
            command('Peek references', 'code.peekReferences'),
            command('Find all references', 'code.findReferences'),
            { separator: true }
          ] satisfies MenuItem[])
        : []),
      {
        label: 'File annotations',
        checked: code.annotationsOn,
        onSelect: () => actions.command('git.toggleAnnotations')
      },
      command('File history', 'git.fileHistory'),
      { separator: true }
    )
  }

  items.push(
    { label: 'Cut', icon: 'trash', disabled: !selection, onSelect: actions.cut },
    { label: 'Copy', icon: 'copy', disabled: !selection, onSelect: actions.copy }
  )
  if (request.isEditable) items.push({ label: 'Paste', icon: 'download', onSelect: actions.paste })
  if (request.isEditable || place.kind !== 'field') {
    items.push({ label: 'Select all', onSelect: actions.selectAll })
  }

  // Markdown, so for notes only. In a source file it is damage, and from a
  // search box it was done to the note behind it.
  if (selection && request.isEditable && place.kind === 'note') {
    items.push(
      { separator: true },
      { label: 'Bold', icon: 'bold', onSelect: () => actions.format('**') },
      { label: 'Italic', icon: 'italic', onSelect: () => actions.format('_') },
      { label: 'Highlight', icon: 'pencil', onSelect: () => actions.format('==') },
      { label: 'Inline code', icon: 'code', onSelect: () => actions.format('`') },
      { label: 'Link', icon: 'link', onSelect: actions.insertLink }
    )
  }

  if (selection) {
    const shown =
      selection.length > SEARCH_LABEL_CHARS
        ? `${selection.slice(0, SEARCH_LABEL_CHARS - 1)}…`
        : selection
    items.push(
      { separator: true },
      {
        label: `Search vault for “${shown}”`,
        icon: 'search',
        onSelect: () => actions.searchVault(selection)
      }
    )
  }

  return items
}
