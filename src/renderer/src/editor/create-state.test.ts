import { describe, expect, it } from 'vitest'
import { ensureSyntaxTree, language } from '@codemirror/language'
import { defaultSettings } from '@shared/settings'
import { createDocumentState } from './create-state'

const stateFor = (kind: string): ReturnType<typeof createDocumentState> =>
  createDocumentState({
    id: 'x',
    content: '# One\n\n**two**\n',
    settings: defaultSettings,
    filePath: `/vault/file.${kind}`,
    kind,
    onDirtyChange: () => {}
  })

describe('createDocumentState', () => {
  it('reads a note as markdown', () => {
    const state = stateFor('markdown')
    expect(state.facet(language)?.name).toBe('markdown')
    expect(ensureSyntaxTree(state, state.doc.length)?.length).toBe(state.doc.length)
  })

  // Neither is shown as text, and both were parsed as though they were: a 24 MB
  // drawing froze the window for 42 seconds.
  it.each(['excalidraw', 'canvas', 'code'])('does not read a %s as markdown', (kind) => {
    expect(stateFor(kind).facet(language)).toBeNull()
  })
})
