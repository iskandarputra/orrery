import type { DocumentKind } from './document-kind'

/**
 * Which documents a command makes sense in.
 *
 * Every command used to run on whatever was in front, and the ones written for
 * notes wrote markdown into source files: "Unwrap paragraphs" joined the lines
 * of a whole program, and "Extract selection" left a `[[link]]` where a function
 * had been. A command says what it needs, and the palette, the menus and the
 * shortcuts all ask here.
 */
export type CommandScope =
  /** A note, in any view. */
  | 'note'
  /** A note whose text can be changed, so not in the reading view. */
  | 'editable note'
  | 'code'
  /** Anything that is text when printed. */
  | 'note or code'

export interface OpenDocument {
  kind: DocumentKind
  readOnly: boolean
}

export function commandFits(scope: CommandScope | undefined, open: OpenDocument | null): boolean {
  if (!scope) return true
  if (!open) return false
  switch (scope) {
    case 'note':
      return open.kind === 'markdown'
    case 'editable note':
      return open.kind === 'markdown' && !open.readOnly
    case 'code':
      return open.kind === 'code'
    case 'note or code':
      return open.kind === 'markdown' || open.kind === 'code'
  }
}

/** What to say to someone who used the shortcut for it anyway. */
export function whyNot(title: string, scope: CommandScope, open: OpenDocument | null): string {
  if (scope === 'editable note' && open?.kind === 'markdown') {
    return `${title}: this note is open for reading only`
  }
  const where = { note: 'notes', 'editable note': 'notes', code: 'code files' } as const
  return `${title} works in ${scope === 'note or code' ? 'notes and code files' : where[scope]} only`
}
