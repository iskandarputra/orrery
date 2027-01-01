import type { EditorView } from '@codemirror/view'
import { openSearchPanel, replaceNext } from '@codemirror/search'
import { moveBlockDown, moveBlockUp } from '@/editor/block-move'
import { unwrapParagraphs } from '@core/reflow'
import { formatTableAt } from '@/editor/table-format'
import { equalSizes, fitSizes, resizePanes } from '@core/pane-sizes'
import {
  canvasFromCluster,
  clusterMoc,
  newCanvas,
  newUniqueNote,
  openRandomNote
} from '@/notes/canvas-commands'
import { openDailyNote } from '@/notes/daily'
import { isHtmlFile } from '@core/html-document'
import { stem } from '@core/paths'
import { markdownForExport } from '@core/export-source'
import { nextViewMode, shownViewMode, type ViewMode } from '@core/view-mode'
import { toggleHighlight } from '@/editor/inline-format'
import { mediaAtCursor } from '@/editor/live-preview/media-at-cursor'
import { findAllReferences, goBack, goTo, peek } from '@/editor/code-navigation'
import { invoke } from '@/services/client'
import { THEMES } from '@/themes/themes'
import type { AppState } from '@/state/store'
import type { Command } from './registry'

/**
 * The active buffer, when it is an HTML file the reader can render.
 *
 * The view-mode commands below change the mode of the note in front. An HTML
 * file has its own two views and its own switch, so the shortcut on the menu
 * has to reach whichever of the two the front tab actually has. It once wrote
 * a setting every note shared instead, so Ctrl+Shift+3 over a web page
 * reformatted every note and left the page as it was.
 */
function activeHtmlBuffer(state: AppState): string | null {
  const id = state.activeId
  if (!id) return null
  const buffer = state.buffers[id]
  if (!buffer || buffer.kind !== 'code' || !isHtmlFile(buffer.fileName)) return null
  return id
}

/**
 * Give the note in front a view mode worked out from the one it is shown in.
 *
 * Nothing happens over anything that is not a note. Code, boards and diffs
 * have no modes, and changing the default from here would be the old mistake
 * again: a keystroke over one document deciding how every note opens.
 */
function setActiveNoteMode(state: AppState, mode: (shown: ViewMode) => ViewMode): void {
  const id = state.activeId
  const buffer = id ? state.buffers[id] : undefined
  if (!id || buffer?.kind !== 'markdown') return
  state.setViewMode(id, mode(shownViewMode(buffer.viewMode, state.settings.editor.viewMode)))
}

/**
 * The size a document starts at, and the bounds it is stepped between.
 *
 * The clamp is the schema's own — a font of 4px is not a smaller document, it
 * is an unreadable one — so a key held down stops rather than running away.
 */
const DEFAULT_FONT_SIZE = 16
const MIN_FONT_SIZE = 8
const MAX_FONT_SIZE = 48

function stepFontSize(state: AppState, by: number): void {
  const e = state.settings.editor
  const next = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, e.fontSize + by))
  if (next !== e.fontSize) state.updateSettings({ editor: { ...e, fontSize: next } })
}

/** What can be asked about the name under the cursor in a code file. */
const CODE_COMMANDS: [string, string, (view: EditorView) => Promise<void>][] = [
  ['code.goToDefinition', 'Go to definition', (v) => goTo(v, 'definition')],
  ['code.goToTypeDefinition', 'Go to type definition', (v) => goTo(v, 'typeDefinition')],
  ['code.goToSourceDefinition', 'Go to source definition', (v) => goTo(v, 'sourceDefinition')],
  ['code.goToImplementation', 'Go to implementations', (v) => goTo(v, 'implementation')],
  ['code.peekDefinition', 'Peek definition', (v) => peek(v, 'definition')],
  ['code.peekReferences', 'Peek references', (v) => peek(v, 'references')],
  ['code.findReferences', 'Find all references', findAllReferences]
]

/** Built-in commands referenced by menu items (src/main/menu.ts) by id. */
export const builtinCommands: Command[] = [
  {
    id: 'file.new',
    title: 'New file',
    run: ({ store }) => store().newUntitled()
  },
  {
    id: 'go.toLine',
    title: 'Go to line…',
    run: ({ store }) => store().openPalette('line')
  },
  {
    id: 'go.toSymbol',
    title: 'Go to symbol…',
    run: ({ store }) => store().openPalette('symbol')
  },
  {
    id: 'file.open',
    title: 'Open file…',
    run: ({ store }) => store().openFileDialog()
  },
  {
    id: 'file.save',
    title: 'Save',
    run: ({ store }) => {
      const { activeId, save } = store()
      if (activeId) void save(activeId)
    }
  },
  {
    id: 'file.saveAs',
    title: 'Save as…',
    run: ({ store }) => {
      const { activeId, save } = store()
      if (activeId) void save(activeId, { forceSaveAs: true })
    }
  },
  {
    id: 'workspace.openFolder',
    title: 'Open folder…',
    run: ({ store }) => store().openFolder()
  },
  {
    id: 'tab.close',
    title: 'Close tab',
    run: ({ store }) => {
      const { activeId, closeTab } = store()
      if (activeId) void closeTab(activeId)
    }
  },
  {
    id: 'view.toggleSidebar',
    title: 'Toggle sidebar',
    run: ({ store }) => store().toggleSidebar()
  },
  {
    id: 'view.themeLight',
    title: 'Appearance: Light',
    run: ({ store }) => store().setThemeMode('light')
  },
  {
    id: 'view.themeDark',
    title: 'Appearance: Dark',
    run: ({ store }) => store().setThemeMode('dark')
  },
  {
    id: 'view.themeSystem',
    title: 'Appearance: System',
    run: ({ store }) => store().setThemeMode('system')
  },
  {
    id: 'view.changeTheme',
    title: 'Change theme…',
    run: ({ store }) => store().openPalette('themes')
  },
  {
    id: 'view.toggleZen',
    title: 'Zen mode',
    run: ({ store }) => store().toggleZenMode()
  },
  {
    id: 'view.toggleFormattingBar',
    title: 'Toggle formatting bar',
    scope: 'note',
    run: ({ store }) => store().toggleFormattingToolbar()
  },
  {
    id: 'note.statistics',
    title: 'Note statistics',
    run: ({ store }) => store().setSidePanel('stats')
  },
  {
    id: 'view.toggleTags',
    title: 'Toggle tags panel',
    run: ({ store }) => store().toggleSidePanel('tags')
  },
  {
    id: 'view.toggleRelated',
    title: 'Toggle related notes panel',
    run: ({ store }) => store().toggleSidePanel('analysis')
  },
  ...THEMES.map((t): Command => ({
    id: `theme.select.${t.id}`,
    title: `Theme: ${t.name} (${t.appearance})`,
    run: ({ store }) => store().selectTheme(t.id)
  })),
  {
    id: 'app.openSettings',
    title: 'Settings…',
    run: ({ store }) => store().openSettings()
  },
  {
    id: 'view.toggleBacklinks',
    title: 'Toggle backlinks panel',
    run: ({ store }) => store().toggleSidePanel('backlinks')
  },
  {
    id: 'view.toggleOutline',
    title: 'Toggle outline panel',
    run: ({ store }) => store().toggleSidePanel('outline')
  },
  {
    id: 'view.toggleTerminal',
    title: 'Toggle terminal',
    run: ({ store }) => store().toggleTerminal()
  },
  {
    id: 'view.toggleFiles',
    title: 'Files',
    // The counterpart to Source Control below. The sidebar has two views now,
    // and a command that reaches only one of them is a one-way door.
    run: ({ store }) => store().showSidebarView('files')
  },
  {
    id: 'view.toggleGit',
    title: 'Source control',
    // On the left, with the file tree, since the work it does is work on those
    // files. It was a right-hand panel until then.
    run: ({ store }) => store().showSidebarView('git')
  },
  {
    id: 'view.toggleSearch',
    title: 'Search in workspace',
    run: ({ store }) => store().showSidebarView('search')
  },
  {
    id: 'ai.openChat',
    title: 'AI: Chat with vault',
    run: ({ store }) => store().toggleSidePanel('ai')
  },
  {
    id: 'ai.reindex',
    title: 'AI: Reindex vault for semantic search',
    run: async ({ store }) => {
      const root = store().rootPath
      if (!root) {
        window.alert('Open a folder first.')
        return
      }
      try {
        const r = await invoke('embeddings:reindex', { rootPath: root })
        window.alert(
          r.embedded === 0
            ? `Index already up to date — ${r.chunks} chunks from ${r.files} notes.`
            : `Embedded ${r.embedded} changed note(s), reused ${r.reused}. ${r.chunks} chunks total.`
        )
      } catch (err) {
        window.alert(`Reindex failed: ${err instanceof Error ? err.message : err}`)
      }
    }
  },
  {
    id: 'view.modeEdit',
    title: 'View mode: Edit (source)',
    run: ({ store }) => {
      const html = activeHtmlBuffer(store())
      if (html) return store().setHtmlReading(html, false)
      setActiveNoteMode(store(), () => 'source')
    }
  },
  {
    id: 'view.modeHybrid',
    title: 'View mode: Hybrid (live preview)',
    scope: 'note',
    run: ({ store }) => setActiveNoteMode(store(), () => 'live')
  },
  {
    id: 'view.modeReading',
    title: 'View mode: Reading (view only)',
    run: ({ store }) => {
      const html = activeHtmlBuffer(store())
      if (html) return store().setHtmlReading(html, true)
      setActiveNoteMode(store(), () => 'reading')
    }
  },
  {
    id: 'view.cycleViewMode',
    title: 'Cycle view mode',
    run: ({ store }) => {
      // An HTML file has two views, not three; cycling it is toggling it.
      const html = activeHtmlBuffer(store())
      if (html) return store().toggleHtmlReading(html)
      setActiveNoteMode(store(), nextViewMode)
    }
  },
  {
    id: 'view.toggleHtmlPreview',
    title: 'Toggle HTML preview',
    run: ({ store }) => {
      const html = activeHtmlBuffer(store())
      if (html) store().toggleHtmlReading(html)
      else store().showToast('Only an HTML file can be previewed', 'info')
    }
  },
  {
    // Kept for the "Source Mode" menu item + existing shortcut: toggle
    // between source (edit) and hybrid (live).
    id: 'view.toggleSourceMode',
    title: 'Toggle source mode',
    scope: 'note',
    run: ({ store }) =>
      setActiveNoteMode(store(), (shown) => (shown === 'source' ? 'live' : 'source'))
  },
  {
    id: 'view.toggleTypewriter',
    title: 'Toggle typewriter mode',
    scope: 'note',
    run: ({ store }) => {
      const e = store().settings.editor
      store().updateSettings({ editor: { ...e, typewriter: !e.typewriter } })
    }
  },
  {
    id: 'view.toggleMinimap',
    title: 'Collapse or expand the minimap',
    scope: 'code',
    run: ({ store }) => {
      const e = store().settings.editor
      store().updateSettings({ editor: { ...e, minimapCollapsed: !e.minimapCollapsed } })
    }
  },
  {
    id: 'view.toggleFocusMode',
    title: 'Toggle focus mode',
    scope: 'note',
    run: ({ store }) => {
      const e = store().settings.editor
      store().updateSettings({ editor: { ...e, focusMode: !e.focusMode } })
    }
  },
  {
    id: 'view.toggleReflow',
    title: 'Toggle reflow paragraphs',
    scope: 'note',
    run: ({ store }) => {
      const m = store().settings.markdown
      store().updateSettings({ markdown: { ...m, reflowParagraphs: !m.reflowParagraphs } })
    }
  },
  {
    id: 'note.openToday',
    title: "Open today's daily note",
    run: () => void openDailyNote()
  },
  {
    id: 'note.history',
    title: 'Version history',
    run: ({ store }) => store().toggleHistory()
  },
  {
    id: 'view.toggleMcp',
    title: 'Toggle MCP tools panel',
    run: ({ store }) => store().toggleSidePanel('mcp')
  },
  {
    id: 'view.toggleBookmarks',
    title: 'Toggle bookmarks panel',
    run: ({ store }) => store().showSidebarView('bookmarks')
  },
  {
    id: 'view.toggleOutgoing',
    title: 'Toggle outgoing links panel',
    run: ({ store }) => store().toggleSidePanel('outgoing')
  },
  {
    id: 'note.toggleBookmark',
    title: 'Bookmark this file',
    run: ({ store }) => {
      const s = store()
      const path = s.activeId ? s.buffers[s.activeId]?.filePath : null
      if (path) s.toggleBookmark(path)
    }
  },
  {
    id: 'note.newUnique',
    title: 'New unique note (timestamp name)',
    run: () => void newUniqueNote()
  },
  {
    id: 'note.random',
    title: 'Open random note',
    run: () => void openRandomNote()
  },
  {
    id: 'canvas.new',
    title: 'New canvas',
    run: () => void newCanvas()
  },
  {
    id: 'canvas.fromCluster',
    title: "Canvas from this note's cluster",
    run: () => void canvasFromCluster()
  },
  {
    id: 'note.clusterMoc',
    title: "Map of content for this note's cluster",
    run: () => void clusterMoc()
  },
  {
    id: 'note.insertTemplate',
    title: 'Insert template…',
    scope: 'editable note',
    run: ({ store }) => store().openPalette('templates')
  },
  {
    id: 'view.toggleSplit',
    title: 'Split editor',
    run: ({ store }) => store().toggleSplit()
  },
  {
    id: 'view.zoomIn',
    title: 'Zoom in',
    run: () => void invoke('window:setZoom', { by: 1 })
  },
  {
    id: 'view.zoomOut',
    title: 'Zoom out',
    run: () => void invoke('window:setZoom', { by: -1 })
  },
  {
    /**
     * The document's own type size, leaving the interface alone.
     *
     * Window zoom scales everything — the sidebar, the tabs, the status bar —
     * which is the right answer for a screen that is too small or too far
     * away, and the wrong one for "this text is a little tight". That is a
     * property of the prose, so it changes the prose: the same `editor.fontSize`
     * the settings dialog offers, stepped from the keyboard and remembered like
     * any other preference.
     */
    id: 'view.pageZoomIn',
    title: 'Zoom in (page only)',
    run: ({ store }) => stepFontSize(store(), 1)
  },
  {
    id: 'view.pageZoomOut',
    title: 'Zoom out (page only)',
    run: ({ store }) => stepFontSize(store(), -1)
  },
  {
    id: 'view.pageZoomReset',
    title: 'Reset page zoom',
    run: ({ store }) => {
      const e = store().settings.editor
      store().updateSettings({ editor: { ...e, fontSize: DEFAULT_FONT_SIZE } })
    }
  },
  {
    id: 'view.zoomReset',
    title: 'Reset zoom',
    run: () => void invoke('window:setZoom', { level: 0 })
  },
  {
    id: 'view.equalPanes',
    title: 'Even out pane widths',
    run: ({ store }) => store().setPaneSizes(equalSizes(store().paneIds.length))
  },
  {
    id: 'view.widenPane',
    title: 'Widen focused pane',
    run: ({ store }) => {
      const { paneSizes, paneIds, focusedPane, setPaneSizes } = store()
      // The divider to the right of the focused pane, or the one to its left
      // when it is the last: widening always means "give this pane more".
      const sizes = fitSizes(paneSizes, paneIds.length)
      if (focusedPane < paneIds.length - 1) setPaneSizes(resizePanes(sizes, focusedPane, 0.05))
      else if (focusedPane > 0) setPaneSizes(resizePanes(sizes, focusedPane - 1, -0.05))
    }
  },
  {
    id: 'view.narrowPane',
    title: 'Narrow focused pane',
    run: ({ store }) => {
      const { paneSizes, paneIds, focusedPane, setPaneSizes } = store()
      const sizes = fitSizes(paneSizes, paneIds.length)
      if (focusedPane < paneIds.length - 1) setPaneSizes(resizePanes(sizes, focusedPane, -0.05))
      else if (focusedPane > 0) setPaneSizes(resizePanes(sizes, focusedPane - 1, 0.05))
    }
  },
  {
    id: 'view.splitRight',
    title: 'Split right',
    run: ({ store }) => store().splitRight()
  },
  {
    id: 'view.closePane',
    title: 'Close pane',
    run: ({ store }) => store().closePane(store().focusedPane)
  },
  {
    id: 'view.workspaces',
    title: 'Workspaces…',
    run: ({ store }) => store().openPalette('workspaces')
  },
  {
    id: 'view.deleteWorkspace',
    title: 'Delete workspace…',
    run: ({ store }) => store().openPalette('workspacesDelete')
  },
  {
    id: 'view.focusNextPane',
    title: 'Focus next pane',
    run: ({ store }) => store().focusNextPane()
  },
  {
    id: 'view.toggleGraph',
    title: 'Open graph view',
    run: ({ store }) => store().toggleGraph()
  },
  {
    id: 'view.toggleAnalytics',
    title: 'Open vault analytics',
    run: ({ store }) => store().toggleAnalytics()
  },
  ...CODE_COMMANDS.map(([id, title, run]): Command => ({
    id,
    title,
    scope: 'code',
    run: async ({ view }) => {
      const v = view()
      if (v) await run(v)
    }
  })),
  { id: 'code.goBack', title: 'Go back', run: () => void goBack() },
  {
    id: 'git.toggleAnnotations',
    title: 'Toggle file annotations (who changed each line)',
    scope: 'code',
    run: ({ store }) => store().toggleAnnotations()
  },
  {
    id: 'git.fileHistory',
    title: 'File history (commits)',
    run: ({ store }) => store().setSidePanel('history')
  },
  {
    id: 'view.expandMedia',
    title: 'Expand diagram, image or equation',
    run: ({ store, view }) => {
      const v = view()
      if (!v) return
      const target = mediaAtCursor(v)
      if (target) store().openMediaViewer(target)
      else store().showToast('Put the cursor in a diagram, image or block equation', 'info')
    }
  },
  {
    id: 'file.print',
    title: 'Print…',
    scope: 'note or code',
    run: async ({ store, view }) => {
      const v = view()
      const active = store().activeId ? store().buffers[store().activeId!] : null
      if (!v || !active) return
      try {
        await invoke('export:print', {
          title: stem(active.fileName),
          markdown: markdownForExport(active.kind, active.fileName, v.state.doc.toString())
        })
      } catch (err) {
        store().showToast(`Print failed: ${err instanceof Error ? err.message : err}`, 'error')
      }
    }
  },
  {
    id: 'file.exportHtml',
    title: 'Export as HTML…',
    scope: 'note or code',
    run: async ({ store, view }) => {
      const v = view()
      const active = store().activeId ? store().buffers[store().activeId!] : null
      if (!v || !active) return
      const title = stem(active.fileName)
      try {
        await invoke('export:html', {
          title,
          markdown: markdownForExport(active.kind, active.fileName, v.state.doc.toString())
        })
      } catch (err) {
        window.alert(`Export failed: ${err instanceof Error ? err.message : err}`)
      }
    }
  },
  {
    id: 'file.exportPdf',
    title: 'Export as PDF…',
    scope: 'note or code',
    run: async ({ store, view }) => {
      const v = view()
      const active = store().activeId ? store().buffers[store().activeId!] : null
      if (!v || !active) return
      const title = stem(active.fileName)
      try {
        await invoke('export:pdf', {
          title,
          markdown: markdownForExport(active.kind, active.fileName, v.state.doc.toString())
        })
      } catch (err) {
        window.alert(`Export failed: ${err instanceof Error ? err.message : err}`)
      }
    }
  },
  {
    id: 'file.openRecent',
    title: 'Open recent…',
    run: ({ store }) => store().openPalette('recent')
  },
  {
    id: 'app.quickOpen',
    title: 'Quick open note',
    run: ({ store }) => store().openPalette('files')
  },
  {
    id: 'app.commandPalette',
    title: 'Command palette',
    run: ({ store }) => store().openPalette('commands')
  },
  {
    id: 'block.moveUp',
    title: 'Move block up',
    scope: 'editable note',
    run: ({ view }) => {
      const v = view()
      if (v) moveBlockUp(v)
    }
  },
  {
    id: 'block.moveDown',
    title: 'Move block down',
    scope: 'editable note',
    run: ({ view }) => {
      const v = view()
      if (v) moveBlockDown(v)
    }
  },
  {
    id: 'format.table',
    title: 'Line up table columns',
    scope: 'editable note',
    run: ({ view }) => {
      const editor = view()
      if (editor) formatTableAt(editor, editor.state.selection.main.head)
    }
  },
  {
    id: 'format.unwrapParagraphs',
    title: 'Unwrap hard-wrapped paragraphs',
    scope: 'editable note',
    run: ({ view }) => {
      const v = view()
      if (!v) return
      // Whole document when nothing is selected; otherwise the selection.
      const { from, to } = v.state.selection.main
      const [start, end] = from === to ? [0, v.state.doc.length] : [from, to]
      const reflowed = unwrapParagraphs(v.state.sliceDoc(start, end))
      if (reflowed !== v.state.sliceDoc(start, end)) {
        v.dispatch({ changes: { from: start, to: end, insert: reflowed } })
      }
    }
  },
  {
    id: 'note.extractSelection',
    title: 'Extract selection to note',
    scope: 'editable note',
    run: async ({ store, view }) => {
      const v = view()
      const root = store().rootPath
      if (!v || !root) return
      const { from, to } = v.state.selection.main
      if (from === to) return
      const content = v.state.sliceDoc(from, to)
      // Name from the first few words of the selection.
      const name =
        content
          .trim()
          .split(/\s+/)
          .slice(0, 6)
          .join(' ')
          .replace(/[\\/:*?"<>|#[\]]/g, '')
          .slice(0, 60) || 'Extracted note'
      try {
        const node = await invoke('fs:createFile', { dirPath: root, name: `${name}.md` })
        await invoke('fs:writeFile', {
          path: node.path,
          content: `# ${name}\n\n${content.trim()}\n`,
          expectedMtimeMs: null
        })
        v.dispatch({ changes: { from, to, insert: `[[${stem(node.path)}]]` } })
        await store().refreshTree()
      } catch (err) {
        window.alert(`Could not extract note: ${err instanceof Error ? err.message : err}`)
      }
    }
  },
  {
    id: 'format.highlight',
    title: 'Highlight selection',
    scope: 'editable note',
    run: ({ view }) => {
      const v = view()
      if (v) {
        toggleHighlight(v)
        v.focus()
      }
    }
  },
  {
    id: 'find.open',
    title: 'Find',
    run: ({ view }) => {
      const v = view()
      if (v) {
        openSearchPanel(v)
        v.focus()
      }
    }
  },
  {
    id: 'find.replace',
    title: 'Replace',
    run: ({ view }) => {
      const v = view()
      if (v) {
        openSearchPanel(v)
        replaceNext(v)
      }
    }
  }
]
