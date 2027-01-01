import { useEffect, useState } from 'react'
import { basename, dirname } from '@core/paths'
import { formatShortcut, shortcutFor } from '@shared/shortcuts'
import { getRegistry } from '@/bootstrap'
import { invoke } from '@/services/client'
import { useStore } from '@/state/store'
import { FileTypeIcon } from './FileIcon'
import { Icon } from './Icon'
import { Logo } from './Logo'

const ACTIONS: { label: string; command: string }[] = [
  { label: 'New note', command: 'file.new' },
  { label: 'Open a file', command: 'file.open' },
  { label: 'Open a folder', command: 'workspace.openFolder' },
  { label: 'All commands', command: 'app.commandPalette' }
]

const CHEATSHEET = [
  { syntax: '# Heading 1', effect: 'Heading' },
  { syntax: '**bold** / *italic*', effect: 'Bold / italic' },
  { syntax: '==highlight==', effect: 'Highlight' },
  { syntax: '- [ ] Task item', effect: 'Checkbox' },
  { syntax: '[[Note Title]]', effect: 'Link to a note' },
  { syntax: '> [!NOTE]', effect: 'Callout' },
  { syntax: '$$ E = mc^2 $$', effect: 'Maths' },
  { syntax: '```mermaid', effect: 'Diagram' }
]

/** One thing to go back to: its name, and where it is for telling two apart. */
function Recent({ path, onOpen }: { path: string; onOpen(): void }): React.JSX.Element {
  return (
    <button className="welcome__row" title={path} onClick={onOpen}>
      <span className="welcome__name">{basename(path)}</span>
      <span className="welcome__where">{dirname(path)}</span>
    </button>
  )
}

/**
 * What is on screen when no file is open.
 *
 * A way back to what was being worked on, then the three ways to start. It was
 * a slogan over four cards, which is a page for somebody deciding whether to
 * download the app rather than for somebody who has.
 */
export function WelcomeView(): React.JSX.Element {
  const openPaths = useStore((s) => s.openPaths)
  const openFolder = useStore((s) => s.openFolder)
  const rootPath = useStore((s) => s.rootPath)
  const recentFolders = useStore((s) => s.settings.recentFolders)
  const keybindings = useStore((s) => s.settings.keybindings)
  const [recentFiles, setRecentFiles] = useState<string[]>([])
  const [guideOpen, setGuideOpen] = useState(false)

  useEffect(() => {
    void invoke('app:getRecentFiles', undefined).then(setRecentFiles)
  }, [])

  // The folder already open is in the sidebar beside this.
  const folders = recentFolders.filter((path) => path !== rootPath).slice(0, 5)

  return (
    <div className="welcome">
      <div className="welcome__column">
        <h1 className="welcome__title">
          <Logo size={32} />
          Orrery
        </h1>

        {recentFiles.length > 0 && (
          <section className="welcome__section">
            <h2>Recent files</h2>
            {recentFiles.slice(0, 5).map((path) => (
              <div className="welcome__recent" key={path}>
                <FileTypeIcon fileName={basename(path)} size={15} />
                <Recent path={path} onOpen={() => void openPaths([path])} />
              </div>
            ))}
          </section>
        )}

        {folders.length > 0 && (
          <section className="welcome__section">
            <h2>Recent folders</h2>
            {folders.map((path) => (
              <div className="welcome__recent" key={path}>
                <Icon name="folder" size={15} className="welcome__folder" />
                <Recent path={path} onOpen={() => void openFolder(path)} />
              </div>
            ))}
          </section>
        )}

        <section className="welcome__section">
          <h2>Start</h2>
          {ACTIONS.map((a) => {
            const keys = shortcutFor(a.command, keybindings)
            return (
              <button
                key={a.command}
                className="welcome__row"
                onClick={() => getRegistry()?.execute(a.command)}
              >
                <span className="welcome__name">{a.label}</span>
                {keys && <kbd>{formatShortcut(keys)}</kbd>}
              </button>
            )
          })}
          <button
            className="welcome__row"
            aria-expanded={guideOpen}
            onClick={() => setGuideOpen((open) => !open)}
          >
            <span className="welcome__name">Markdown guide</span>
            <Icon name={guideOpen ? 'chevron-up' : 'chevron-down'} size={13} />
          </button>
          {guideOpen && (
            <dl className="welcome__guide">
              {CHEATSHEET.map((c) => (
                <div key={c.syntax}>
                  <dt>{c.effect}</dt>
                  <dd>
                    <code>{c.syntax}</code>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </div>
  )
}
