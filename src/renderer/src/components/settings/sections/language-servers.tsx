import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@/services/client'
import { allServers, howToGet, type ServerSource, type ServerSpec } from '@core/lsp-servers'
import { Icon } from '../../Icon'
import { SettingRow } from '../controls'

const DESCRIPTION: Record<ServerSource, (server: ServerSpec) => string> = {
  included: () => 'Comes with Orrery',
  installed: (server) => `Yours: ${server.command}`,
  missing: howToGet
}
const LABEL: Record<ServerSource, string> = {
  included: 'Included',
  installed: 'Installed',
  missing: 'Missing'
}

/** Language servers, where each comes from, and how to get the ones that are not here. */
export function LanguageServersSection(): React.JSX.Element {
  const [installed, setInstalled] = useState<Record<string, ServerSource> | null>(null)
  const [filter, setFilter] = useState('')
  /** Bumped to ask again; the lookup itself belongs in an effect, not a click. */
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    invoke('lsp:installed', undefined)
      .then((found) => live && setInstalled(found))
      .catch(() => live && setInstalled({}))
    return () => {
      live = false
    }
  }, [attempt])

  const refresh = useCallback((): void => {
    setInstalled(null)
    setAttempt((n) => n + 1)
  }, [])

  const wanted = filter.trim().toLowerCase()
  const shown = allServers().filter((server) => server.label.toLowerCase().includes(wanted))
  // Until the answer is in, nothing is called missing.
  const isMissing = (server: ServerSpec): boolean => installed?.[server.id] === 'missing'
  const groups = [
    { title: 'Ready', servers: shown.filter((server) => !isMissing(server)) },
    {
      title: 'Not on this machine',
      servers: shown.filter(isMissing).sort((a, b) => a.label.localeCompare(b.label))
    }
  ].filter((group) => group.servers.length > 0)

  return (
    <>
      <p className="set-note">
        These answer questions about code: errors, completion, definitions and references. The usual
        ones come with Orrery. The rest belong to a language&apos;s own tools, and are used as soon
        as they are installed. Highlighting works without any of them.
      </p>
      <div className="kb-header-row">
        <div className="theme-filter-input-wrap">
          <Icon name="search" size={12} />
          <input
            type="text"
            placeholder="Filter languages…"
            aria-label="Filter languages"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <button className="btn" onClick={refresh}>
          Re-check
        </button>
      </div>
      {groups.length === 0 && <p className="set-note">No language matches that.</p>}
      {groups.map(({ title, servers }) => (
        <section key={title}>
          <h3 className="set-group">{title}</h3>
          {servers.map((server) => {
            const source = installed?.[server.id]
            return (
              <SettingRow
                key={server.id}
                label={server.label}
                description={source ? DESCRIPTION[source](server) : 'Checking…'}
              >
                <span
                  className={`lsp-pill${source && source !== 'missing' ? ' lsp-pill--on' : ''}`}
                >
                  {source ? LABEL[source] : '…'}
                </span>
              </SettingRow>
            )
          })}
        </section>
      ))}
    </>
  )
}
