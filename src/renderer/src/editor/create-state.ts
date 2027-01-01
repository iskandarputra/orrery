import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  toggleBlockComment
} from '@codemirror/commands'
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown'
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit
} from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { lintGutter } from '@codemirror/lint'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, type Extension } from '@codemirror/state'
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection
} from '@codemirror/view'
import type { Settings } from '@shared/settings'
import { documentKind, type DocumentKind } from '@core/document-kind'
import { languageCompartment } from './code-language'
import { gitGutter } from './git-gutter'
import { indentGuides } from './indent-guides'
import { vimMode } from './vim-mode'
import { changeRuler } from './change-ruler'
import { minimap } from './minimap'
import { minimapMode, rulerWidth } from '@core/minimap-mode'
import { tableAutoFormat } from './table-format'
import { changeDocument } from './lsp-session'
import { annotations } from './annotations'
import { findAllReferences, goBack, goTo, peek } from './code-navigation'
import { peekView } from './peek'
import { lspHover } from './lsp-hover'
import { lspCompletion } from './lsp-completion'
import { docPathFacet } from './doc-context'
import { toggleHighlight } from './inline-format'
import { HighlightExtension } from './markdown/highlight-extension'
import { blockHandles } from './block-handles'
import { blockMoveKeymap } from './block-move'
import { focusMode, typewriterMode } from './modes'
import { pasteAssets } from './paste-assets'
import { reflowField, reflowParagraphs } from './live-preview/reflow-view'
import { pluginEditorExtensions } from '@/plugins/registry'
import { bumpDocVersion } from '@/state/doc-version'
import { scheduleStatsUpdate } from '@/state/editor-stats'
import { bufferRegistry } from './buffer-registry'
import { livePreview } from './live-preview'
import { orreryEditorTheme } from './theme'

/**
 * Compartments allow live reconfiguration (settings changes) without
 * recreating states. They are shared keys — each EditorState instance tracks
 * its own content for them.
 */
export const settingsCompartment = new Compartment()

/**
 * The editing behaviours a source file wants and a note does not: a gutter to
 * navigate by, brackets that close and match, folding, and indentation that
 * reacts to what you type. None of these were wired up anywhere before, because
 * until now every buffer was markdown.
 */
function codeExtensions(settings: Settings): Extension {
  const e = settings.editor
  const mode = minimapMode(e)
  return [
    // Code has its own wrap setting, off by default. It used to follow the
    // prose one, which defaults on, so every code file wrapped and the column
    // alignment that indentation and indent guides depend on was lost.
    e.wordWrapCode ? EditorView.lineWrapping : [],
    annotations(),
    lineNumbers(),
    highlightActiveLineGutter(),
    gitGutter(),
    minimap(mode === 'full'),
    // Beside the minimap rather than instead of it: the minimap says what the
    // shape of the file is, the ruler says where in the whole of it the edits
    // are, and the minimap only ever draws the part of the file it is scrolled
    // near. Reads the same gitGutter field, so the two cannot disagree.
    //
    // Collapsed, the ruler is not beside the minimap, it *is* the minimap: the
    // canvas goes and this widens to take its place, which is why the width
    // comes from the mode rather than being fixed.
    changeRuler({ width: rulerWidth(mode) }),
    indentGuides(e.indentGuides),
    // Draws whatever a language server reports; harmless when none is installed.
    lintGutter(),
    lspHover(),
    lspCompletion(),
    keymap.of([
      {
        key: 'F12',
        run: (view) => {
          void goTo(view, 'definition')
          // Claimed unconditionally, here and below: the answer arrives
          // asynchronously, and letting the key fall through would act on it
          // twice.
          return true
        }
      },
      {
        key: 'Mod-F12',
        run: (view) => {
          void goTo(view, 'implementation')
          return true
        }
      },
      {
        key: 'Alt-F12',
        run: (view) => {
          void peek(view, 'definition')
          return true
        }
      },
      {
        key: 'Shift-F12',
        run: (view) => {
          void peek(view, 'references')
          return true
        }
      },
      {
        key: 'Shift-Alt-F12',
        run: (view) => {
          void findAllReferences(view)
          return true
        }
      },
      {
        key: 'Ctrl-Alt--',
        run: () => {
          void goBack()
          return true
        }
      }
    ]),
    peekView(),
    highlightActiveLine(),
    foldGutter(),
    bracketMatching(),
    closeBrackets(),
    indentOnInput(),
    highlightSelectionMatches(),
    // Column selection on Alt-drag, with the crosshair that signals it is armed.
    // Mod-D (next occurrence) and Mod-Shift-L (all occurrences) already come
    // from searchKeymap; this is the third of the three, and the only one that
    // was missing.
    rectangularSelection(),
    crosshairCursor(),
    EditorState.tabSize.of(e.tabSize),
    indentUnit.of(' '.repeat(e.tabSize)),
    keymap.of([
      ...closeBracketsKeymap,
      ...foldKeymap,
      // defaultKeymap binds Mod-/ for line comments but leaves block comments
      // unbound.
      { key: 'Mod-Shift-/', run: toggleBlockComment }
    ])
  ]
}

/**
 * Coalesce edits into one didChange per idle moment, per file.
 *
 * A server re-analyses the whole document on every change notification, so
 * sending one per keystroke makes it do far more work than the typing warrants
 * and puts the answers further behind the cursor, not closer.
 */
const SYNC_DELAY_MS = 300
const syncTimers = new Map<string, ReturnType<typeof setTimeout>>()

function scheduleSync(path: string, text: string): void {
  const existing = syncTimers.get(path)
  if (existing) clearTimeout(existing)
  syncTimers.set(
    path,
    setTimeout(() => {
      syncTimers.delete(path)
      void changeDocument(path, text)
    }, SYNC_DELAY_MS)
  )
}

export function settingsExtensions(settings: Settings, kind: DocumentKind = 'markdown'): Extension {
  const e = settings.editor
  // Before the split by kind: someone who edits in vim edits everything in vim,
  // and a note is not a special case for them.
  const vim = vimMode(e.vimMode)
  // Code is not prose: none of the markdown machinery below applies to it, and
  // most of it actively misreads it.
  if (kind === 'code') return [vim, codeExtensions(settings)]
  // A surface-backed document — a board, a drawing, a diff — is a container the
  // app never shows as text. Everything below would parse its JSON as markdown,
  // building live-preview decorations, a mermaid pass and an image pass over a
  // document nobody reads, on every keystroke the surface commits.
  if (kind !== 'markdown') return vim
  const rendered = e.viewMode !== 'source' // 'live' and 'reading' both render
  const reading = e.viewMode === 'reading' // fully rendered, read-only
  // In Reading mode (pure preview), always render markdown and reflow paragraphs like VS Code.
  const showLivePreview = reading || (settings.markdown.livePreview && rendered)
  const reflow = reading || (showLivePreview && settings.markdown.reflowParagraphs)
  return [
    vim,
    e.wordWrap || reflow ? EditorView.lineWrapping : [],
    e.lineNumbers && !reading ? lineNumbers() : [],
    // Handles are for editing; a rendered document has nothing to drag.
    reading ? [] : blockHandles(),
    e.highlightActiveLine && !reading ? highlightActiveLine() : [],
    e.typewriter && !reading ? typewriterMode() : [],
    e.focusMode && !reading ? focusMode() : [],
    EditorState.tabSize.of(e.tabSize),
    indentUnit.of(' '.repeat(e.tabSize)),
    showLivePreview
      ? livePreview({
          fancyBullets: settings.markdown.fancyBullets,
          interactiveCheckboxes: settings.markdown.interactiveCheckboxes,
          showImages: settings.markdown.showImages,
          // Reading mode renders statically — clicking never reveals raw source.
          reveal: !reading
        })
      : [],
    reflowParagraphs(reflow),
    // Nothing to tidy where the source is never shown or edited.
    tableAutoFormat(!reading && settings.markdown.autoFormatTables),
    // Reading mode: no cursor, no edits — a clean rendered document.
    reading ? [EditorView.editable.of(false), EditorState.readOnly.of(true)] : [],
    pluginEditorExtensions(settings)
  ]
}

export interface CreateDocumentStateOptions {
  id: string
  content: string
  settings: Settings
  /** Filesystem path — lets image rendering resolve relative asset paths. */
  filePath?: string | null
  /** Defaults to what the file name implies; untitled buffers are markdown. */
  kind?: DocumentKind
  onDirtyChange(dirty: boolean): void
}

/** Build the complete EditorState for a document buffer. */
export function createDocumentState(options: CreateDocumentStateOptions): EditorState {
  const { id, content, settings, filePath = null, onDirtyChange } = options
  const kind = options.kind ?? (filePath ? documentKind(filePath) : 'markdown')
  const isCode = kind === 'code'
  // Not `!isCode`. A drawing or a board is neither, and for as long as the two
  // were treated as opposites its JSON was parsed as markdown behind the
  // canvas: 35 of the 42 seconds a 24 MB drawing took to open.
  const isProse = kind === 'markdown'

  return EditorState.create({
    doc: content,
    extensions: [
      docPathFacet.of(filePath),
      history(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      EditorView.clickAddsSelectionRange.of((e) => e.altKey),
      isCode
        ? // Filled in once the grammar has loaded; see code-language.ts.
          languageCompartment.of([])
        : isProse
          ? markdown({
              base: markdownLanguage, // GFM: tables, task lists, strikethrough, autolink
              codeLanguages: languages,
              extensions: [HighlightExtension]
            })
          : [],
      orreryEditorTheme(),
      // CodeMirror disables spellcheck by default; prose wants it on, and
      // Electron's checker supplies the underline and the suggestions. Code
      // does not: every identifier would be underlined as a misspelling.
      EditorView.contentAttributes.of({ spellcheck: isProse ? 'true' : 'false' }),
      // Pasting an image into a note files it as an asset and links it. In a
      // source file that is never what was meant.
      isProse ? pasteAssets() : [],
      isProse ? reflowField : [],
      search({ top: true }),
      keymap.of([
        // List continuation, block moves and the highlight shortcut are all
        // markdown editing gestures.
        ...(isProse
          ? [{ key: 'Mod-Shift-h', run: toggleHighlight }, ...blockMoveKeymap, ...markdownKeymap]
          : []),
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        indentWithTab
      ]),
      settingsCompartment.of(settingsExtensions(settings, kind)),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          onDirtyChange(bufferRegistry.isDirty(id, update.state.doc))
          // Language servers want every keystroke, but not one IPC round trip
          // per keystroke; they re-analyse on each didChange.
          if (isCode && filePath) scheduleSync(filePath, update.state.doc.toString())
          // Views rendered from the document (the canvas) re-read on this.
          bumpDocVersion(id)
        }
        if (update.docChanged || update.selectionSet) {
          scheduleStatsUpdate(update.state)
        }
      })
    ]
  })
}
