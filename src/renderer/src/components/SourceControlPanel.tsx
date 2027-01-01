import { useEffect, useState } from 'react'
import { EMPTY_STATUS, stagedChanges, unstagedChanges, type GitChange } from '@core/git-status'
import { EMPTY_DIFF_STATS, type DiffStat, type DiffStats } from '@core/git-numstat'
import { basename } from '@core/paths'
import { sectionTotals, type ChangeTotals } from '@core/change-totals'
import { invoke } from '@/services/client'
import { useStore } from '@/state/store'
import { EmptyState } from './PanelBits'
import { ChangeTree } from './ChangeTree'
import { FileTypeIcon } from './FileIcon'
import { DiffCount } from './DiffCount'
import { GitGraph } from './GitGraph'
import { Icon } from './Icon'

/** One letter per state, as git and every git UI spell them. */
const LETTER: Record<NonNullable<GitChange['staged']>, string> = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R',
  copied: 'C',
  untracked: 'U',
  conflicted: '!'
}

function Row({
  change,
  side,
  stat,
  onPrimary,
  onDiscard
}: {
  change: GitChange
  side: 'staged' | 'unstaged'
  /** How much this file changed, once the counts have arrived. */
  stat?: DiffStat
  onPrimary: (change: GitChange) => void
  onDiscard?: (change: GitChange) => void
}): React.JSX.Element {
  const state = side === 'staged' ? change.staged : change.unstaged
  const openDiff = useStore((s) => s.openDiff)

  return (
    <div className="scm-row" title={change.from ? `${change.from} → ${change.path}` : change.path}>
      {/* Clicking the name shows the diff, as it does in VS Code — opening the
          file is what the file tree is for, and the question here is what changed. */}
      <button className="scm-row__name" onClick={() => openDiff(change.path, side === 'staged')}>
        {/* The same mark the file tree and the tabs draw, so a file is
            recognisable by its type here too rather than only by its name. */}
        <FileTypeIcon fileName={change.path} size={13} className="scm-row__icon" />
        <span className="scm-row__file">{basename(change.path)}</span>
      </button>
      <DiffCount stat={stat} />
      <div className="scm-row__actions">
        {onDiscard && (
          <button
            className="icon-btn scm-row__act"
            aria-label={`Discard changes in ${change.path}`}
            title="Discard changes"
            onClick={() => onDiscard(change)}
          >
            <Icon name="undo" size={13} />
          </button>
        )}
        <button
          className="icon-btn scm-row__act"
          aria-label={`${side === 'staged' ? 'Unstage' : 'Stage'} ${change.path}`}
          title={side === 'staged' ? 'Unstage' : 'Stage'}
          onClick={() => onPrimary(change)}
        >
          <Icon name={side === 'staged' ? 'minus' : 'plus'} size={13} />
        </button>
      </div>
      <span className={`scm-row__state scm-row__state--${state}`}>
        {state ? LETTER[state] : ''}
      </span>
    </div>
  )
}

/**
 * One of the panel's sections: a header that opens and closes it, with the
 * section's totals and its one action beside the title, and what it holds.
 *
 * The header is a row rather than one button, because the action is a button
 * of its own and a button cannot hold another. `data-section` names it for
 * anything that has to find one, since "Staged Changes" contains "Changes".
 */
function Section({
  id,
  title,
  open,
  onToggle,
  summary,
  action,
  children
}: {
  id: 'staged' | 'changes' | 'history'
  title: string
  open: boolean
  onToggle: () => void
  summary?: React.ReactNode
  action?: { label: string; run: () => void }
  children: React.ReactNode
}): React.JSX.Element {
  const list = id !== 'history'
  return (
    <div
      className={`scm__part scm__part--${list ? 'list' : 'graph'}${open ? ' scm__part--open' : ''}`}
      data-section={id}
    >
      <div className={`scm__section${open ? ' scm__section--open' : ''}`}>
        <button className="scm__section-toggle" aria-expanded={open} onClick={onToggle}>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
          <span className="scm__section-title">{title}</span>
        </button>
        {summary}
        {action && (
          <button className="scm__group-act" onClick={action.run}>
            {action.label}
          </button>
        )}
      </div>
      {open && (list ? <div className="scm__body">{children}</div> : children)}
    </div>
  )
}

/**
 * How much a section holds, on the right of its header: the lines, as its rows
 * add up to, and the number of files.
 *
 * Shown with the section closed as much as open, since a closed section is
 * exactly when the size of what is in it is worth knowing.
 */
function ChangeSummary({
  totals,
  counted
}: {
  totals: ChangeTotals
  /** Whether the line counts have arrived; until then the files stand alone. */
  counted: boolean
}): React.JSX.Element | null {
  if (totals.files === 0) return null
  const files = `${totals.files} file${totals.files === 1 ? '' : 's'}`
  const lines = counted
    ? `: ${totals.insertions} line${totals.insertions === 1 ? '' : 's'} added, ${totals.deletions} removed`
    : ''
  return (
    <span className="scm__summary" title={`${files} changed${lines}`}>
      {/* A side with nothing on it is left out, as it is on a row: "+0" reads
          as a count that went wrong rather than as no lines. */}
      {counted && totals.insertions > 0 && (
        <span className="scm-count__add">+{totals.insertions}</span>
      )}
      {counted && totals.deletions > 0 && (
        <span className="scm-count__del">-{totals.deletions}</span>
      )}
      <span className="scm__summary-files">{files}</span>
    </span>
  )
}

/**
 * Source control for the vault.
 *
 * Deliberately a working-tree view rather than a git client: what changed,
 * what is staged, and a commit box. Anything that reaches the network — push,
 * pull, fetch — is absent, so nothing here can fail in a way that needs
 * credentials or leaves the repository mid-operation.
 */
export function SourceControlPanel(): React.JSX.Element {
  const rootPath = useStore((s) => s.rootPath)
  const showToast = useStore((s) => s.showToast)
  const git = useStore((s) => s.settings.git)
  const viewMode = git.fileViewMode
  const updateSettings = useStore((s) => s.updateSettings)
  // Read in the store, where the source control icon counts it too.
  const repo = useStore((s) => (s.gitStatus?.rootPath === rootPath ? s.gitStatus : null))
  const refreshGitStatus = useStore((s) => s.refreshGitStatus)
  const isRepo = repo ? repo.isRepo : null
  const status = repo?.status ?? EMPTY_STATUS
  /**
   * The line counts, with the vault they were read for.
   *
   * Kept until replaced, so a read in the background does not blank every
   * number while it runs. But only for that vault: a count from the last one
   * must not land on a row of this one that happens to share its path.
   */
  const [counted, setCounted] = useState<{ rootPath: string | null; stats: DiffStats }>({
    rootPath: null,
    stats: EMPTY_DIFF_STATS
  })
  const stats = counted.rootPath === rootPath ? counted.stats : EMPTY_DIFF_STATS
  const statsIn = counted.rootPath === rootPath
  const [message, setMessage] = useState('')
  const sections = git.sections
  const [busy, setBusy] = useState(false)

  /**
   * What makes the panel read again. Not a button any more, or not only: a
   * commit in a terminal, a save, a checkout from the graph and the window
   * coming back all arrive as a new status in the store, so the list, the
   * history and the icon's count move together and nobody has to ask.
   */
  const noteGitChange = useStore((s) => s.noteGitChange)
  const refresh = (): void => noteGitChange('repository')

  // Read again whenever the panel opens. What it draws first is the store's
  // last read, which is only as current as the last signal that arrived, and an
  // edit made from the integrated terminal in a closed folder sends none.
  useEffect(() => {
    if (rootPath) void refreshGitStatus()
  }, [rootPath, refreshGitStatus])

  // The counts follow each status, and the rows are drawn without waiting for
  // them. They are a number on a row rather than the row itself, they cost two
  // more git processes and a read for each new file, and a repository too large
  // or too broken to count should still list what changed. So they arrive late
  // and land on rows already on screen, and only while the panel is: the icon
  // needs the files, not the lines.
  useEffect(() => {
    if (!rootPath || !repo?.isRepo) return
    let live = true
    const untracked = repo.status.changes
      .filter((c) => c.staged === 'untracked' || c.unstaged === 'untracked')
      .map((c) => c.path)
    void invoke('git:diffStats', { rootPath, untracked }).then((read) => {
      if (live) setCounted({ rootPath, stats: read })
    })
    return () => {
      live = false
    }
  }, [rootPath, repo])

  const act = async (run: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    try {
      await run()
      // Read now, not after the settle every other signal waits for. The rows
      // are drawn from the store's last read, so for those 150ms a staged file
      // still showed as staged, and a click on it opened a diff of nothing.
      void refreshGitStatus()
      refresh()
    } finally {
      setBusy(false)
    }
  }

  if (!rootPath) return <EmptyState icon="git-branch">Open a folder to see its changes.</EmptyState>
  if (isRepo === null) return <EmptyState icon="git-branch">Checking for a repository…</EmptyState>
  if (!isRepo) {
    return (
      <EmptyState icon="git-branch">
        This vault is not a git repository. Run <code>git init</code> in it to track changes.
      </EmptyState>
    )
  }

  const tree = viewMode === 'tree'
  const staged = stagedChanges(status)
  const unstaged = unstagedChanges(status)
  const clean = staged.length === 0 && unstaged.length === 0

  const stage = (paths: string[]): Promise<void> =>
    act(() => invoke('git:stage', { rootPath, paths }))
  const unstage = (paths: string[]): Promise<void> =>
    act(() => invoke('git:unstage', { rootPath, paths }))

  const discard = (change: GitChange): Promise<void> | undefined => {
    // Unrecoverable: git keeps no copy of a discarded change, so this asks
    // first and names the file it is about to throw away.
    const verb = change.unstaged === 'untracked' ? 'Delete' : 'Discard changes in'
    if (!window.confirm(`${verb} "${change.path}"? This cannot be undone.`)) return
    return act(() =>
      invoke('git:discard', {
        rootPath,
        paths: change.unstaged === 'untracked' ? [] : [change.path],
        untracked: change.unstaged === 'untracked' ? [change.path] : []
      })
    )
  }

  const toggleSection = (name: keyof typeof sections): void =>
    updateSettings({ git: { ...git, sections: { ...sections, [name]: !sections[name] } } })

  const commit = async (): Promise<void> => {
    if (!message.trim() || staged.length === 0) return
    await act(async () => {
      const result = await invoke('git:commit', { rootPath, message })
      if (result === null) {
        showToast('git refused the commit — check your git identity is configured', 'error')
      } else {
        setMessage('')
        showToast(`Committed ${staged.length} file${staged.length === 1 ? '' : 's'}`, 'success')
      }
    })
  }

  return (
    <div className="scm">
      {/* This view's own header, built like the file tree's so the two views
          match: the branch is the title, and the actions that belong to source
          control sit where the tree's actions sit. */}
      <div className="sidebar__header">
        <div className="sidebar__header-top">
          <div className="sidebar__workspace-info">
            <span className="sidebar__eyebrow">Source control</span>
            <div className="sidebar__title-row">
              <span className="scm__branch" title="Current branch">
                <Icon name="git-branch" size={13} />
                {status.branch ?? 'detached'}
              </span>
              {(status.ahead > 0 || status.behind > 0) && (
                <span className="scm__ab" title={`${status.ahead} ahead, ${status.behind} behind`}>
                  {status.ahead > 0 && `↑${status.ahead}`}
                  {status.behind > 0 && `↓${status.behind}`}
                </span>
              )}
            </div>
          </div>
          <div className="sidebar__actions">
            <button
              className="icon-btn"
              aria-label={tree ? 'View as list' : 'View as tree'}
              aria-pressed={tree}
              title={tree ? 'View as list' : 'View as tree'}
              onClick={() =>
                updateSettings({ git: { ...git, fileViewMode: tree ? 'list' : 'tree' } })
              }
            >
              <Icon name={tree ? 'list-tree' : 'list'} size={13} />
            </button>
            <button
              className="icon-btn"
              aria-label="Refresh status"
              title="Refresh"
              onClick={refresh}
            >
              <Icon name="refresh" size={13} />
            </button>
          </div>
        </div>
      </div>

      <div className="scm__commit">
        <textarea
          className="scm__message"
          placeholder={staged.length ? 'Commit message' : 'Stage something to commit'}
          value={message}
          rows={2}
          disabled={staged.length === 0}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void commit()
          }}
        />
        <button
          className="scm__commit-btn"
          disabled={busy || staged.length === 0 || !message.trim()}
          onClick={() => void commit()}
          title="Commit staged changes (Ctrl+Enter)"
        >
          Commit {staged.length > 0 && `(${staged.length})`}
        </button>
      </div>

      {/* Staged Changes above Changes, as VS Code has them, and the graph under
          both. Each opens and closes on its own: they were an accordion, so
          looking at what was about to be committed meant hiding the history
          it was about to join. Staged Changes is only there when something is. */}
      {staged.length > 0 && (
        <Section
          id="staged"
          title="Staged Changes"
          open={sections.staged}
          onToggle={() => toggleSection('staged')}
          summary={<ChangeSummary totals={sectionTotals(staged, stats.staged)} counted={statsIn} />}
          action={{ label: 'Unstage all', run: () => void unstage(staged.map((c) => c.path)) }}
        >
          <ChangeTree
            items={staged}
            getPath={(c) => c.path}
            mode={viewMode}
            renderRow={(c) => (
              <Row
                change={c}
                side="staged"
                stat={stats.staged[c.path]}
                onPrimary={(x) => void unstage([x.path])}
              />
            )}
          />
        </Section>
      )}

      <Section
        id="changes"
        title="Changes"
        open={sections.changes}
        onToggle={() => toggleSection('changes')}
        summary={
          <ChangeSummary totals={sectionTotals(unstaged, stats.unstaged)} counted={statsIn} />
        }
        action={
          unstaged.length > 0
            ? { label: 'Stage all', run: () => void stage(unstaged.map((c) => c.path)) }
            : undefined
        }
      >
        {clean ? (
          <EmptyState icon="check">No changes: the working tree is clean.</EmptyState>
        ) : unstaged.length === 0 ? (
          <EmptyState icon="check">Everything is staged.</EmptyState>
        ) : (
          <ChangeTree
            items={unstaged}
            getPath={(c) => c.path}
            mode={viewMode}
            renderRow={(c) => (
              <Row
                change={c}
                side="unstaged"
                stat={stats.unstaged[c.path]}
                onPrimary={(x) => void stage([x.path])}
                onDiscard={(x) => void discard(x)}
              />
            )}
          />
        )}
      </Section>

      <Section
        id="history"
        title="History"
        open={sections.graph}
        onToggle={() => toggleSection('graph')}
      >
        <GitGraph />
      </Section>
    </div>
  )
}
