import { isHtmlFile } from '@core/html-document'
import { basename, dirname, stem } from '@core/paths'
import { shownViewMode } from '@core/view-mode'
import { formatShortcut, shortcutFor } from '@shared/shortcuts'
import { getRegistry } from '@/bootstrap'
import { getActiveView } from '@/editor/active-view'
import { formatAndUnwrapNote } from '@/editor/format-helpers'
import { invoke } from '@/services/client'
import { useStore } from '@/state/store'
import {
  closeContextMenu,
  openMenuUnder,
  useContextMenu,
  type MenuItem
} from './context-menu/context-menu'
import { Icon, type IconName } from './Icon'
import { copyText } from '@/services/clipboard'

export function HeaderBar(): React.JSX.Element | null {
  const activeId = useStore((s) => s.activeId)
  const buffer = useStore((s) => (s.activeId ? s.buffers[s.activeId] : null))
  const rootPath = useStore((s) => s.rootPath)
  const sidebarVisible = useStore((s) => s.settings.sidebar.visible)
  const toggleSidebar = useStore((s) => s.toggleSidebar)
  const showFormattingToolbar = useStore((s) => s.showFormattingToolbar)
  const toggleFormattingToolbar = useStore((s) => s.toggleFormattingToolbar)
  const defaultViewMode = useStore((s) => s.settings.editor.viewMode)
  const setViewMode = useStore((s) => s.setViewMode)
  const htmlReading = useStore((s) => (s.activeId ? !!s.htmlReading[s.activeId] : false))
  const setHtmlReading = useStore((s) => s.setHtmlReading)
  const zenMode = useStore((s) => s.zenMode)
  const toggleZenMode = useStore((s) => s.toggleZenMode)
  const annotationsOn = useStore((st) => st.annotationsOn)
  const toggleAnnotations = useStore((st) => st.toggleAnnotations)
  const showToast = useStore((s) => s.showToast)

  if (!activeId || !buffer) return null

  // Calculate breadcrumbs from rootPath to filePath
  let folderBreadcrumb = ''
  if (rootPath && buffer.filePath && buffer.filePath.startsWith(rootPath)) {
    const rel = buffer.filePath.slice(rootPath.length).replace(/^[/\\]+/, '')
    const dir = dirname(rel)
    if (dir && dir !== '.') {
      folderBreadcrumb = dir
    }
  }

  // Only prose has words, a reading time, and a raw-versus-rendered to switch
  // between. Offering "Edit / Hybrid / Read" over a board, a diff or a
  // TypeScript file is not merely useless: none of those buttons would change
  // anything there. `create-state.ts` returns before the view mode is read for
  // anything but markdown, which is the same fact from the other end.
  const isProse = buffer.kind === 'markdown'
  // This note's mode, not the default. The switch used to write the setting,
  // so reading one note decided how every note opened after it, and a new empty
  // one arrived read-only with nothing to read.
  const viewMode = shownViewMode(buffer.viewMode, defaultViewMode)
  // An HTML file has the same two things to be looked at — its source and the
  // page it makes — so it gets a switch of its own. Not the one above: a page
  // has two views rather than three, and the reader keeps which one it is in
  // beside its consents to load and run things.
  const isHtml = buffer.kind === 'code' && isHtmlFile(buffer.fileName)

  const exportAs = async (format: 'html' | 'pdf'): Promise<void> => {
    const view = getActiveView()
    if (!view) return
    const title = stem(buffer.fileName)
    try {
      await invoke(`export:${format}`, { title, markdown: view.state.doc.toString() })
      showToast(`Exported ${title}.${format}`, 'success')
    } catch (err) {
      showToast(`Export failed: ${err instanceof Error ? err.message : String(err)}`, 'error')
    }
  }

  const handleCopyMarkdown = async (): Promise<void> => {
    const view = getActiveView()
    if (!view) return
    await copyText(view.state.doc.toString())
    showToast('Markdown copied to clipboard', 'success')
  }

  /** A menu item that runs a command, showing the keys that run it too. */
  const command = (label: string, icon: IconName, id: string): MenuItem => {
    const keys = shortcutFor(id, useStore.getState().settings.keybindings)
    return {
      label,
      icon,
      ...(keys ? { hint: formatShortcut(keys) } : {}),
      onSelect: () => getRegistry()?.execute(id)
    }
  }

  /**
   * What is done to this file now and then.
   *
   * These were eight unlabelled icons along the header, two of them the same
   * sparkle with different meanings, and three of them second copies of a
   * button on one of the rails.
   */
  const menuItems = (): MenuItem[] => [
    ...(buffer.kind === 'markdown' || buffer.kind === 'code'
      ? [command('Find in this file', 'search', 'find.open')]
      : []),
    ...(isProse
      ? ([
          {
            label: 'Formatting bar',
            icon: 'type',
            checked: showFormattingToolbar,
            onSelect: toggleFormattingToolbar
          },
          { label: 'Tidy paragraphs', icon: 'tidy', onSelect: formatAndUnwrapNote },
          command('Version history', 'clock', 'note.history'),
          { separator: true },
          {
            label: 'Export as HTML…',
            icon: 'download',
            onSelect: () => void exportAs('html')
          },
          { label: 'Export as PDF…', icon: 'download', onSelect: () => void exportAs('pdf') },
          { label: 'Copy as markdown', icon: 'copy', onSelect: () => void handleCopyMarkdown() },
          { separator: true }
        ] satisfies MenuItem[])
      : []),
    ...(buffer.filePath && (isProse || buffer.kind === 'code')
      ? ([
          ...(buffer.kind === 'code'
            ? [
                {
                  label: 'File annotations',
                  icon: 'pencil' as const,
                  checked: annotationsOn,
                  onSelect: toggleAnnotations
                }
              ]
            : []),
          command('File history', 'git-branch', 'git.fileHistory'),
          { separator: true }
        ] satisfies MenuItem[])
      : []),
    {
      label: 'Zen mode',
      icon: 'maximize',
      checked: zenMode,
      onSelect: toggleZenMode
    }
  ]

  return (
    <header className="header-bar">
      {/* Left: Sidebar toggle + Breadcrumbs */}
      <div className="header-bar__left">
        {!sidebarVisible && (
          <button
            className="icon-btn header-bar__toggle-sidebar"
            title="Show sidebar (Ctrl+B)"
            onClick={toggleSidebar}
          >
            <Icon name="columns" size={15} />
          </button>
        )}
        <div className="header-bar__breadcrumbs" title={buffer.filePath ?? buffer.fileName}>
          {rootPath && (
            <>
              <span className="breadcrumb-vault" onClick={toggleSidebar}>
                <span>{basename(rootPath)}</span>
              </span>
              <span className="breadcrumb-sep">/</span>
            </>
          )}
          {folderBreadcrumb && (
            <>
              <span className="breadcrumb-folder">{folderBreadcrumb}</span>
              <span className="breadcrumb-sep">/</span>
            </>
          )}
          <span className="breadcrumb-file">
            <span className="breadcrumb-file__name">{buffer.fileName}</span>
            {buffer.isDirty && (
              <span className="breadcrumb-dirty" title="Unsaved changes">
                ●
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="header-bar__right">
        {/* View mode segmented switcher, for this note only. Markdown only,
            since nothing else has the three modes. */}
        {isProse && (
          <div className="header-viewmode" role="radiogroup" aria-label="View mode">
            <button
              role="radio"
              aria-checked={viewMode === 'source'}
              className={`header-viewmode__btn${viewMode === 'source' ? ' header-viewmode__btn--active' : ''}`}
              title="Edit mode (raw markdown source)"
              onClick={() => setViewMode(activeId, 'source')}
            >
              <Icon name="pencil" size={12} />
              <span>Edit</span>
            </button>
            <button
              role="radio"
              aria-checked={viewMode === 'live'}
              className={`header-viewmode__btn${viewMode === 'live' ? ' header-viewmode__btn--active' : ''}`}
              title="Hybrid mode (interactive live preview)"
              onClick={() => setViewMode(activeId, 'live')}
            >
              <Icon name="columns" size={12} />
              <span>Hybrid</span>
            </button>
            <button
              role="radio"
              aria-checked={viewMode === 'reading'}
              className={`header-viewmode__btn${viewMode === 'reading' ? ' header-viewmode__btn--active' : ''}`}
              title="Reading mode (rendered read-only)"
              onClick={() => setViewMode(activeId, 'reading')}
            >
              <Icon name="eye" size={12} />
              <span>Read</span>
            </button>
          </div>
        )}

        {/* The same choice for an HTML file, over its own buffer. */}
        {isHtml && (
          <div className="header-viewmode" role="radiogroup" aria-label="View mode">
            <button
              role="radio"
              aria-checked={!htmlReading}
              className={`header-viewmode__btn${!htmlReading ? ' header-viewmode__btn--active' : ''}`}
              title="Edit mode (HTML source)"
              onClick={() => setHtmlReading(activeId, false)}
            >
              <Icon name="pencil" size={12} />
              <span>Edit</span>
            </button>
            <button
              role="radio"
              aria-checked={htmlReading}
              className={`header-viewmode__btn${htmlReading ? ' header-viewmode__btn--active' : ''}`}
              title="Reading mode (the rendered page)"
              onClick={() => setHtmlReading(activeId, true)}
            >
              <Icon name="eye" size={12} />
              <span>Read</span>
            </button>
          </div>
        )}

        <button
          className="icon-btn header-bar__more"
          title="More actions"
          aria-haspopup="menu"
          // Kept from the window, which closes a menu on any press and would
          // leave this one to open it straight back up.
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) =>
            useContextMenu.getState().open
              ? closeContextMenu()
              : openMenuUnder(e.currentTarget, menuItems())
          }
        >
          <Icon name="more-horizontal" size={16} />
        </button>
      </div>
    </header>
  )
}
