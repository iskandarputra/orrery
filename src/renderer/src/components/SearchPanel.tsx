import { useCallback, useEffect, useRef, useState } from 'react'
import type { BacklinkHit } from '@shared/types'
import { parseSearchQuery } from '@core/search-operators'
import { invoke } from '@/services/client'
import { useStore } from '@/state/store'
import { Icon } from './Icon'
import { EmptyState, ResultGroups } from './PanelBits'

/** Full-text search over the vault: the sidebar's second view. */
export function SearchBody(): React.JSX.Element {
  const rootPath = useStore((s) => s.rootPath)
  const openPaths = useStore((s) => s.openPaths)
  const openPdfAt = useStore((s) => s.openPdfAt)
  const seed = useStore((s) => s.searchSeed)
  const handledSeed = useRef(0)
  const [query, setQuery] = useState(seed.query)
  const [regex, setRegex] = useState(false)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  // "Find in Folder" arrives as a seed with the folder in it: taken as the
  // starting value when the panel opens for it, and applied below when the
  // panel was already open.
  const [include, setInclude] = useState(seed.include ?? '')
  const [exclude, setExclude] = useState('')
  // The filters are collapsed until wanted, and stay open once a filter is set
  // — hiding a filter that is narrowing the results is how you get a search
  // that appears to be broken.
  const [filtersOpen, setFiltersOpen] = useState(!!seed.include)
  // During render rather than in an effect, as React has state follow a prop:
  // an effect would draw the old filter first and then the new one.
  const [includeSeed, setIncludeSeed] = useState(seed.token)
  if (seed.token !== includeSeed) {
    setIncludeSeed(seed.token)
    if (seed.include !== undefined) {
      setInclude(seed.include)
      setFiltersOpen(true)
    }
  }
  const [hits, setHits] = useState<BacklinkHit[] | null>(null)
  const [searched, setSearched] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const run = useCallback(
    (term = query): void => {
      if (!rootPath || !term.trim()) return
      setSearched(term)
      // Operators are translated in front of the search rather than taught to
      // it: there are two implementations, and neither has to learn anything.
      const parsed = parseSearchQuery(term, regex)
      // Typed filters add to the boxes rather than replacing them, so
      // `path:src` and an exclude set by hand both apply.
      const bothIncludes = [include, parsed.include].filter(Boolean).join(', ')
      const bothExcludes = [exclude, parsed.exclude].filter(Boolean).join(', ')
      if (!parsed.query && !bothIncludes && !bothExcludes) return

      void invoke('workspace:search', {
        rootPath,
        // A query of only filters means "show me what is in there", which is a
        // pattern matching every line rather than a search for empty text.
        query: parsed.query || '.',
        regex: parsed.query ? parsed.regex : true,
        caseSensitive,
        wholeWord: parsed.query ? wholeWord : false,
        include: bothIncludes,
        exclude: bothExcludes
      })
        .then(setHits)
        .catch(() => setHits([]))
    },
    [rootPath, query, regex, caseSensitive, wholeWord, include, exclude]
  )

  // Arriving from "search the vault for this", run it without being asked.
  useEffect(() => {
    if (seed.token === handledSeed.current || !seed.query) return
    handledSeed.current = seed.token
    setQuery(seed.query)
    run(seed.query)
    // `run` is recreated on every query change; depending on it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed])

  // Arriving from "Find in Folder", with the folder already set above: ready
  // for the query, wherever the focus was.
  useEffect(() => {
    if (seed.include !== undefined) inputRef.current?.focus()
  }, [seed])

  if (!rootPath) return <EmptyState icon="search">Open a folder to search across it.</EmptyState>

  const fileCount = new Set((hits ?? []).map((h) => h.path)).size

  return (
    <div className="gsearch">
      <div className="gsearch__bar">
        <input
          ref={inputRef}
          className="gsearch__input"
          placeholder="Search the vault"
          title="Narrow it with path:, file: or tag:"
          value={query}
          autoFocus
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
        />
        <button
          className={`gsearch__opt${caseSensitive ? ' gsearch__opt--on' : ''}`}
          title="Match case (Alt+C)"
          onClick={() => setCaseSensitive((v) => !v)}
        >
          Aa
        </button>
        <button
          className={`gsearch__opt${wholeWord ? ' gsearch__opt--on' : ''}`}
          title="Match whole word"
          aria-pressed={wholeWord}
          aria-label="Match whole word"
          onClick={() => setWholeWord((v) => !v)}
        >
          ab
        </button>
        <button
          className={`gsearch__opt${regex ? ' gsearch__opt--on' : ''}`}
          title="Regular expression (Alt+R)"
          aria-pressed={regex}
          aria-label="Use regular expression"
          onClick={() => setRegex((v) => !v)}
        >
          .*
        </button>
        <button
          className={`gsearch__opt${filtersOpen || include || exclude ? ' gsearch__opt--on' : ''}`}
          title="Files to include and exclude"
          aria-expanded={filtersOpen}
          aria-label="Toggle file filters"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          <Icon name="filter" size={13} />
        </button>
      </div>

      {(filtersOpen || include || exclude) && (
        <div className="gsearch__filters">
          <label className="gsearch__filter">
            <span className="gsearch__filter-label">include</span>
            <input
              className="gsearch__filter-input"
              placeholder="*.md, src/**"
              value={include}
              onChange={(e) => setInclude(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && run()}
            />
          </label>
          <label className="gsearch__filter">
            <span className="gsearch__filter-label">exclude</span>
            <input
              className="gsearch__filter-input"
              placeholder="**/*.lock, dist"
              value={exclude}
              onChange={(e) => setExclude(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && run()}
            />
          </label>
        </div>
      )}
      {hits === null ? (
        <EmptyState icon="search">Press Enter to search every text file in the vault.</EmptyState>
      ) : hits.length === 0 ? (
        <EmptyState icon="search">No matches found for “{searched}”.</EmptyState>
      ) : (
        <>
          <div className="rpanel-count">
            <span className="rpanel-count__badge">{hits.length}</span> matches in {fileCount} file
            {fileCount === 1 ? '' : 's'}
          </div>
          <ResultGroups
            hits={hits}
            onOpen={(path, hit) => (hit?.page ? openPdfAt(path, hit.page) : void openPaths([path]))}
          />
        </>
      )}
    </div>
  )
}
