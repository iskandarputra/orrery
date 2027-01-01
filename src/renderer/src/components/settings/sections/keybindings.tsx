import { useState, useMemo } from 'react'
import { DEFAULT_SHORTCUTS } from '@shared/shortcuts'
import { useStore } from '@/state/store'
import { Icon } from '../../Icon'

const LABELS: { id: string; label: string }[] = [
  { id: 'file.new', label: 'New file' },
  { id: 'app.quickOpen', label: 'Quick open note' },
  { id: 'app.commandPalette', label: 'Command palette' },
  { id: 'file.open', label: 'Open file' },
  { id: 'workspace.openFolder', label: 'Open folder' },
  { id: 'file.save', label: 'Save' },
  { id: 'file.saveAs', label: 'Save as' },
  { id: 'tab.close', label: 'Close tab' },
  { id: 'app.openSettings', label: 'Settings' },
  { id: 'find.open', label: 'Find' },
  { id: 'find.replace', label: 'Replace' },
  { id: 'format.highlight', label: 'Highlight selection' },
  { id: 'note.extractSelection', label: 'Extract to note' },
  { id: 'view.toggleSidebar', label: 'Toggle sidebar' },
  { id: 'view.toggleTerminal', label: 'Toggle terminal' },
  { id: 'view.toggleBacklinks', label: 'Backlinks panel' },
  { id: 'view.toggleOutline', label: 'Outline panel' },
  { id: 'view.toggleSearch', label: 'Workspace search' },
  { id: 'ai.openChat', label: 'AI chat' },
  { id: 'view.toggleGraph', label: 'Graph view' },
  { id: 'view.toggleHtmlPreview', label: 'HTML preview' },
  { id: 'view.pageZoomIn', label: 'Zoom in (page only)' },
  { id: 'view.pageZoomOut', label: 'Zoom out (page only)' },
  { id: 'view.pageZoomReset', label: 'Reset page zoom' }
]

const BINDABLE = LABELS.map((b) => ({ ...b, dflt: DEFAULT_SHORTCUTS[b.id] ?? '' }))

export function KeybindingsSection(): React.JSX.Element {
  const settings = useStore((s) => s.settings)
  const update = useStore((s) => s.updateSettings)
  const kb = settings.keybindings
  const [filter, setFilter] = useState('')

  const setBinding = (id: string, dflt: string, value: string): void => {
    const next = { ...kb }
    if (!value.trim() || value.trim() === dflt) delete next[id]
    else next[id] = value.trim()
    update({ keybindings: next })
  }

  const filtered = useMemo(() => {
    if (!filter.trim()) return BINDABLE
    const q = filter.trim().toLowerCase()
    return BINDABLE.filter(
      (b) => b.label.toLowerCase().includes(q) || b.id.toLowerCase().includes(q)
    )
  }, [filter])

  return (
    <>
      <div className="kb-header-row">
        <h3 className="set-group" style={{ margin: 0 }}>
          Shortcuts
        </h3>
        <div className="theme-filter-input-wrap">
          <Icon name="search" size={12} />
          <input
            type="text"
            placeholder="Filter shortcuts…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>
      <p className="set-note">
        Electron accelerator format (e.g. <code>CmdOrCtrl+Shift+X</code>). Clear a field to restore
        the default. Applied immediately.
      </p>
      <div className="kb-table">
        {filtered.map((b) => (
          <div className="kb-row" key={b.id}>
            <span className="kb-action">{b.label}</span>
            <input
              className="kb-input"
              defaultValue={kb[b.id] ?? b.dflt}
              placeholder={b.dflt}
              onBlur={(e) => setBinding(b.id, b.dflt, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </div>
        ))}
      </div>
    </>
  )
}
