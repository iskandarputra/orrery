import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@/services/client'
import { allServers, type ServerSource, type ServerSpec } from '@core/lsp-servers'
import { SettingRow } from '../controls'

const DESCRIPTION: Record<ServerSource, (server: ServerSpec) => string> = {
  included: () => 'Comes with Orrery',
  installed: (server) => `Yours: ${server.command}`,
  missing: (server) => `To get it, run: ${server.install}`
}
const LABEL: Record<ServerSource, string> = {
  included: 'Included',
  installed: 'Installed',
  missing: 'Missing'
}

/** Language servers, where each comes from, and how to get the ones that are not here. */
export function LanguageServersSection(): React.JSX.Element {
  const [installed, setInstalled] = useState<Record<string, ServerSource> | null>(null)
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

  return (
    <>
      <h3 className="set-group">Language servers</h3>
      <p className="set-note">
        These answer questions about code: errors, completion, definitions and references. Most come
        with Orrery. Rust, Go and C use the one from their own toolchain, and one you have installed
        yourself is used before the one included here.
      </p>
      {allServers().map((server) => {
        const source = installed?.[server.id]
        return (
          <SettingRow
            key={server.id}
            label={server.label}
            description={source ? DESCRIPTION[source](server) : 'Checking…'}
          >
            <span className={`lsp-pill${source && source !== 'missing' ? ' lsp-pill--on' : ''}`}>
              {source ? LABEL[source] : '…'}
            </span>
          </SettingRow>
        )
      })}
      <SettingRow label="Re-check" description="After installing one, look again">
        <button className="btn" onClick={refresh}>
          Re-check
        </button>
      </SettingRow>
    </>
  )
}
