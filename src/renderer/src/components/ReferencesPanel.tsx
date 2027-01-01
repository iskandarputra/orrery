import { useMemo } from 'react'
import { groupByFile } from '@core/code-locations'
import { openLocation } from '@/editor/code-navigation'
import { useStore } from '@/state/store'
import { EmptyState, ResultGroups } from './PanelBits'

/** Every use of a name, kept while you go through them one by one. */
export function ReferencesBody(): React.JSX.Element {
  const references = useStore((s) => s.references)
  const hits = useMemo(
    () =>
      groupByFile(references?.locations ?? []).flatMap(({ path, items }) =>
        items.map((l) => ({
          path,
          line: l.line + 1,
          snippet: l.text.trim(),
          character: l.character
        }))
      ),
    [references]
  )

  if (!references) {
    return (
      <EmptyState icon="code">
        Right-click a name in a code file and choose Find all references.
      </EmptyState>
    )
  }
  const files = new Set(hits.map((h) => h.path)).size
  return (
    <div className="references">
      <div className="rpanel-count">
        <span className="rpanel-count__badge">{hits.length}</span> reference
        {hits.length === 1 ? '' : 's'} to <code>{references.symbol}</code> in {files} file
        {files === 1 ? '' : 's'}
      </div>
      <ResultGroups
        hits={hits}
        onOpen={(path, hit) => {
          const place = hits.find((h) => h === hit) ?? hits.find((h) => h.path === path)
          if (place) {
            void openLocation({ path, line: place.line - 1, character: place.character })
          }
        }}
      />
    </div>
  )
}
