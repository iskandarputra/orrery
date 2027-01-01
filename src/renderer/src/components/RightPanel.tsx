import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { documentSymbols } from '@core/symbols'
import { surfaceForKind } from '@/plugins/registry'
import { getActiveView } from '@/editor/active-view'
import { useEditorStats } from '@/state/editor-stats'
import { useStore } from '@/state/store'
import type { SidePanel } from '@/state/ui'
import { AiChatBody } from './AiChat'
import { BacklinksBody } from './BacklinksPanel'
import { McpBody } from './McpPanel'
import { OutgoingBody } from './OutgoingPanel'
import { NoteAnalysisBody } from './NoteAnalysisPanel'
import { ReferencesBody } from './ReferencesPanel'
import { FileHistoryBody } from './FileHistoryPanel'
import { TagsBody } from './TagsPanel'
import { Icon, type IconName } from './Icon'
import { EmptyState } from './PanelBits'

/**
 * The outline: headings in a note, declarations in a code file.
 *
 * Both come from the same reader. A code file has structure too, and the panel
 * used to answer a request for it by explaining that markdown headings were not
 * present, which is true and no help at all.
 */
function OutlineBody(): React.JSX.Element {
  const stats = useEditorStats()
  const activeId = useStore((s) => s.activeId)
  const fileName = useStore((s) => (s.activeId ? (s.buffers[s.activeId]?.fileName ?? '') : ''))
  const isCode = useStore((s) => (s.activeId ? s.buffers[s.activeId]?.kind === 'code' : false))
  // A board, a drawing or a table has no outline to read, and telling someone
  // to add "# Headings" to a spreadsheet is advice that would corrupt it.
  const surface = useStore((s) =>
    s.activeId ? surfaceForKind(s.buffers[s.activeId]?.kind ?? '') : null
  )
  const [filter, setFilter] = useState('')
  const symbols = useMemo(() => {
    const view = getActiveView()
    if (!activeId || !view) return []
    return documentSymbols(view.state.doc.toString(), fileName)
    // `stats` ticks on every edit and is the trigger rather than an input: the
    // document it stands for is read imperatively above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, fileName, stats])
  const minDepth = symbols.length ? Math.min(...symbols.map((s) => s.depth)) : 0

  const filtered = useMemo(() => {
    if (!filter.trim()) return symbols
    const q = filter.trim().toLowerCase()
    return symbols.filter((s) => s.name.toLowerCase().includes(q))
  }, [symbols, filter])

  const jump = (line: number): void => {
    const view = getActiveView()
    if (!view) return
    const pos = view.state.doc.line(line).from
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
    view.focus()
  }

  if (!activeId) return <EmptyState icon="list">Open a file to see its outline.</EmptyState>
  if (surface)
    return (
      <EmptyState icon="list">{`An outline is for text, not for ${surface.label} files.`}</EmptyState>
    )
  if (symbols.length === 0)
    return (
      <EmptyState icon="list">
        {isCode
          ? 'Nothing to outline: no functions, classes or types found in this file.'
          : 'No headings found. Add # Headings to create a table of contents.'}
      </EmptyState>
    )

  let activeLine = -1
  const caretLine = stats.line
  for (const s of symbols) if (s.line <= caretLine) activeLine = s.line

  return (
    <div className="outline-container">
      <div className="outline-filter">
        <Icon name="search" size={12} className="outline-filter__icon" />
        <input
          type="text"
          className="outline-filter__input"
          placeholder={isCode ? 'Filter symbols…' : 'Filter headings…'}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setFilter('')}
        />
        {filter && (
          <button
            className="outline-filter__clear"
            title="Clear filter (Esc)"
            aria-label="Clear filter"
            onClick={() => setFilter('')}
          >
            <Icon name="x" size={11} />
          </button>
        )}
      </div>

      <div className="outline-count-bar">
        <span>
          {filtered.length} of {symbols.length} {isCode ? 'symbols' : 'headings'}
        </span>
      </div>

      <div className="outline">
        {filtered.map((symbol) => (
          <button
            key={`${symbol.line}:${symbol.name}`}
            className={`outline__item outline__item--l${symbol.depth - minDepth}${
              symbol.line === activeLine ? ' outline__item--active' : ''
            }`}
            style={{ paddingLeft: 8 + (symbol.depth - minDepth) * 12 }}
            onClick={() => jump(symbol.line)}
            title={`Line ${symbol.line}`}
          >
            <span className="outline__level-badge">
              {symbol.kind === 'heading' ? `H${symbol.depth + 1}` : <Icon name="code" size={10} />}
            </span>
            <span className="outline__label">{symbol.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function DocStatsBody(): React.JSX.Element {
  const activeId = useStore((s) => s.activeId)
  const buffer = useStore((s) => (s.activeId ? s.buffers[s.activeId] : null))
  const stats = useEditorStats()

  if (!activeId || !buffer) {
    return <EmptyState icon="info">Open a note to see its metrics and statistics.</EmptyState>
  }

  const readingTimeMin = Math.max(1, Math.ceil(stats.words / 200))
  const speakingTimeMin = Math.max(1, Math.ceil(stats.words / 130))

  const rows: [string, string][] = [
    ['Words', stats.words.toLocaleString()],
    ['Characters', stats.characters.toLocaleString()],
    ['Lines', stats.lines.toLocaleString()],
    ['Reading time', `${readingTimeMin} min`],
    ['Speaking time', `${speakingTimeMin} min`]
  ]

  return (
    <div className="rpanel-stats">
      <dl className="rpanel-stats__list">
        {rows.map(([label, value]) => (
          <div className="rpanel-stats__row" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {buffer.filePath && (
        <p className="rpanel-stats__path">
          <span>Location</span>
          <code>{buffer.filePath}</code>
        </p>
      )}
    </div>
  )
}

/** The rail beside the panel, which the pointer's distance from the edge includes. */
const RAIL_WIDTH = 44

interface PanelGroup {
  id: string
  label: string
  icon: IconName
  views: { id: SidePanel; label: string }[]
}

/**
 * Four buttons over eight views.
 *
 * Every view had a button of its own, ten icons in a column with nothing to say
 * which mattered or how "Links", "Outgoing" and "Analysis" differed. These are
 * the questions somebody has about the note in front of them: what is in it,
 * what is it joined to, what are its facts, and what can I ask about it. What
 * is about the vault instead is on the other side.
 */
const GROUPS: PanelGroup[] = [
  {
    id: 'outline',
    label: 'Outline',
    icon: 'list',
    views: [{ id: 'outline', label: 'Outline' }]
  },
  {
    id: 'links',
    label: 'Links',
    icon: 'link',
    views: [
      { id: 'backlinks', label: 'Incoming' },
      { id: 'outgoing', label: 'Outgoing' },
      { id: 'analysis', label: 'Related' },
      { id: 'references', label: 'References' }
    ]
  },
  {
    id: 'info',
    label: 'Info',
    icon: 'info',
    views: [
      { id: 'stats', label: 'Statistics' },
      { id: 'history', label: 'History' },
      { id: 'tags', label: 'Tags' }
    ]
  },
  {
    id: 'ai',
    label: 'AI',
    icon: 'chat',
    views: [
      { id: 'ai', label: 'Chat' },
      { id: 'mcp', label: 'Tools' }
    ]
  }
]

export function RightPanel(): React.JSX.Element {
  const panel = useStore((s) => s.sidePanel)
  const setSidePanel = useStore((s) => s.setSidePanel)
  const width = useStore((s) => s.settings.rightPanel.width)
  const setWidth = useStore((s) => s.setRightPanelWidth)
  const dragging = useRef(false)
  const asideRef = useRef<HTMLElement>(null)

  /**
   * As the sidebar does it: the element's own width while dragging, the
   * setting once at the end. A width written per mouse move is a store update,
   * an IPC message and a disk write per pixel.
   */
  const startResize = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault()
      const el = asideRef.current
      if (!el) return
      dragging.current = true
      document.body.classList.add('is-resizing')
      const grip = event.clientX - el.getBoundingClientRect().left
      let latest = el.getBoundingClientRect().width

      const onMove = (e: MouseEvent): void => {
        if (!dragging.current) return
        latest = Math.min(720, Math.max(220, window.innerWidth - (e.clientX - grip) - RAIL_WIDTH))
        el.style.width = `${latest}px`
      }
      const onUp = (): void => {
        dragging.current = false
        document.body.classList.remove('is-resizing')
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        setWidth(Math.round(latest))
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    },
    [setWidth]
  )

  const group = GROUPS.find((g) => g.views.some((v) => v.id === panel))

  // The view each group was last left on, so its button goes back there.
  const lastView = useRef<Partial<Record<string, SidePanel>>>({})
  useEffect(() => {
    if (group && panel) lastView.current[group.id] = panel
  }, [group, panel])

  return (
    <>
      {panel && (
        <aside className="rpanel" ref={asideRef} style={{ width }}>
          <div className="rpanel__resizer" onMouseDown={startResize} />
          <div className="rpanel__title-row">
            <span className="rpanel__title">{group?.label}</span>
            <button
              className="icon-btn rpanel__close-btn"
              title="Close panel"
              aria-label="Close panel"
              onClick={() => setSidePanel(null)}
            >
              <Icon name="x" size={13} />
            </button>
          </div>
          {group && group.views.length > 1 && (
            <div className="rpanel__views" role="tablist" aria-label={group.label}>
              {group.views.map((v) => (
                <button
                  key={v.id}
                  role="tab"
                  aria-selected={panel === v.id}
                  className={`rpanel__view${panel === v.id ? ' rpanel__view--active' : ''}`}
                  onClick={() => setSidePanel(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
          <div className="rpanel__scroll">
            {panel === 'outline' && <OutlineBody />}
            {panel === 'backlinks' && <BacklinksBody />}
            {panel === 'outgoing' && <OutgoingBody />}
            {panel === 'mcp' && <McpBody />}
            {panel === 'ai' && <AiChatBody />}
            {panel === 'stats' && <DocStatsBody />}
            {panel === 'analysis' && <NoteAnalysisBody />}
            {panel === 'references' && <ReferencesBody />}
            {panel === 'history' && <FileHistoryBody />}
            {panel === 'tags' && <TagsBody />}
          </div>
        </aside>
      )}

      {/* The rail outlives the panel it drives, the way an activity bar does:
          every view stays one click away instead of needing the panel reopened
          first to find out what is in it. */}
      <nav className="rpanel-rail" role="tablist" aria-label="Side panel">
        {GROUPS.map((g) => {
          const showing = g === group
          return (
            <button
              key={g.id}
              role="tab"
              aria-selected={showing}
              aria-label={g.label}
              // As the left-hand rail does: drawn here, so it appears at once.
              data-tip={g.label}
              className={`rpanel__tab${showing ? ' rpanel__tab--active' : ''}`}
              onClick={() =>
                setSidePanel(showing ? null : (lastView.current[g.id] ?? g.views[0]!.id))
              }
            >
              <Icon name={g.icon} size={17} />
            </button>
          )
        })}
      </nav>
    </>
  )
}
