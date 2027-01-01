import type { Extension } from '@codemirror/state'
import type { DocumentKind } from '@core/document-kind'
import type { Settings } from '@shared/settings'
import type { Command } from '@/commands/registry'
import type { useStore } from '@/state/store'

/**
 * The surface a orrery plugin programs against. Kept deliberately narrow and
 * versioned by addition only — the same contract will back external/community
 * modules and AI capabilities later; built-ins prove it today.
 */
/**
 * A whole editing surface for a kind of file the text editor cannot show.
 *
 * The seam that makes a third-party editor a first-class file type rather than
 * something bolted beside one. A surface claims files by name, is rendered in
 * place of the editor, and reads and writes the buffer's document like any
 * other view of it — so dirty state, saving, undo and reload-from-disk are the
 * app's own and not reimplemented per surface.
 */
export interface DocumentSurface {
  /** Stable id, kebab-case. Becomes the DocumentKind of the files it claims. */
  id: string
  /** Shown where a text document would report its language. */
  label: string
  /**
   * Whether this surface owns the file. Consulted before the built-in
   * classification, so a surface can claim an extension that would otherwise
   * be read as code — which is the point of registering one.
   */
  claims(fileName: string): boolean
  /**
   * Rendered instead of the text editor. Given only the buffer id: everything
   * else it needs, including the document, it reads through the app's own
   * state, the same way the built-in surfaces do.
   */
  Component: (props: { bufferId: string }) => React.JSX.Element
  /**
   * The file is not text, so do not read it as text.
   *
   * Without this the app slurps the file into a document before the surface is
   * ever asked about it, which for a database or an image means megabytes of
   * binary decoded as UTF-8 and held in memory for nothing. A binary surface
   * opens with an empty document and reads the file itself, by path.
   */
  binary?: boolean
  /**
   * Save this document, for a surface whose file is not the buffer's text.
   *
   * Without it, Ctrl+S on a binary surface writes the buffer's document — which
   * for a binary one is empty — straight over somebody's file. A surface that
   * can become dirty must be able to save itself, and this is where it says so.
   * Returns false if it could not, having already reported why.
   */
  save?(bufferId: string): Promise<boolean>
  /**
   * Take back the last change, or make it again.
   *
   * Ctrl+Z belongs to the editor when a note is open; a surface that changes
   * something other than a text document has to be asked instead. Returns
   * false when there was nothing to do, so the caller can leave the keystroke
   * alone rather than swallowing it.
   */
  undo?(bufferId: string): Promise<boolean>
  redo?(bufferId: string): Promise<boolean>
  /**
   * The tab has gone: let go of anything being held for it.
   *
   * Called after the prompt that asks about unsaved work, so by this point the
   * answer is in — either it was saved or it was given up on. A surface that
   * keeps changes somewhere other than the buffer has to be told, or "close
   * without saving" leaves them sitting there to be picked up by the next tab
   * that opens the same file.
   */
  close?(bufferId: string): void
  /**
   * How to make a new one, if that makes sense for the format.
   *
   * Without this a surface can only open files that already exist — which,
   * for a drawing, means the app can edit them but never start one. Registering
   * it contributes a command, so the surface reaches the palette and the menus
   * the same way built-in file types do.
   */
  create?: {
    /** Command label, e.g. "New drawing". */
    label: string
    /** Base file name, before the extension and any deduplicating suffix. */
    baseName: string
    /** Extension, without the dot. */
    extension: string
    /** Contents of a blank one. */
    template: string
  }
}

export interface PluginContext {
  /** Add commands to the app-wide registry (menus, shortcuts, palette). */
  registerCommand(command: Command): void
  /**
   * Contribute a CodeMirror extension to every document editor. The factory
   * re-runs whenever a preference changes, or a note's view mode does, so
   * plugins can react. It does not re-run for what the app records about
   * itself, such as open tabs or the window's size: see `sameForEditor`.
   *
   * `settings.editor.viewMode` is the mode of the document being built for,
   * which is not always the default: each note can be switched on its own.
   */
  addEditorExtension(factory: (settings: Settings) => Extension): void
  /**
   * Contribute an editing surface for a kind of file, making it a first-class
   * document rather than text the editor would misread.
   */
  registerDocumentSurface(surface: DocumentSurface): void
  /** Read app state and dispatch actions. */
  store: typeof useStore
}

export type { DocumentKind }

export interface OrreryPlugin {
  /** Unique id, kebab-case (e.g. 'wikilinks'). */
  id: string
  name: string
  activate(ctx: PluginContext): void
}
