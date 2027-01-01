import { useEffect, useState } from 'react'
import type { FileCommit } from '@core/git-file-history'
import { invoke } from '@/services/client'
import { useStore } from '@/state/store'
import { EmptyState } from './PanelBits'

const LIMIT = 200

/** The commits that changed the open file. Each opens as what it did to it. */
export function FileHistoryBody(): React.JSX.Element {
  const path = useStore((s) => (s.activeId ? (s.buffers[s.activeId]?.filePath ?? null) : null))
  const openDiff = useStore((s) => s.openDiff)
  const revision = useStore((s) => s.gitRepositoryRevision)
  const [shown, setShown] = useState<{ path: string; commits: FileCommit[] } | null>(null)

  // A diff has no file of its own, and opening one from this list must not
  // empty the list: the file it is the history of stays until another is open.
  useEffect(() => {
    if (!path) return
    let live = true
    void invoke('git:fileHistory', { path, limit: LIMIT })
      .catch((): FileCommit[] => [])
      .then((commits) => live && setShown({ path, commits }))
    return () => {
      live = false
    }
  }, [path, revision])

  if (!shown) {
    return path ? (
      <p className="rpanel-empty">Reading the history…</p>
    ) : (
      <EmptyState icon="clock">Open a file to see which commits changed it.</EmptyState>
    )
  }
  if (shown.commits.length === 0) {
    return <EmptyState icon="clock">No commit has this file in it yet.</EmptyState>
  }
  return (
    <ul className="file-history">
      {shown.commits.map((commit) => (
        <li key={commit.hash}>
          <button
            className="file-history__commit"
            title={`${commit.subject}\n${commit.hash}`}
            onClick={() => openDiff(commit.path, false, commit.hash)}
          >
            <span className="file-history__subject">{commit.subject}</span>
            <span className="file-history__meta">
              {commit.author} · {commit.date} · {commit.hash.slice(0, 7)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
