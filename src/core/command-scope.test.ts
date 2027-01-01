import { describe, expect, it } from 'vitest'
import { commandFits, whyNot, type CommandScope } from './command-scope'

const note = { kind: 'markdown', readOnly: false }
const reading = { kind: 'markdown', readOnly: true }
const code = { kind: 'code', readOnly: false }
const board = { kind: 'canvas', readOnly: false }

describe('commandFits', () => {
  it.each<[CommandScope | undefined, boolean[]]>([
    // note, a note being read, code, a board, nothing open
    [undefined, [true, true, true, true, true]],
    ['note', [true, true, false, false, false]],
    ['editable note', [true, false, false, false, false]],
    ['code', [false, false, true, false, false]],
    ['note or code', [true, true, true, false, false]]
  ])('%s', (scope, expected) => {
    expect([note, reading, code, board, null].map((open) => commandFits(scope, open))).toEqual(
      expected
    )
  })
})

describe('whyNot', () => {
  it('blames the file or the view, whichever it was', () => {
    expect(whyNot('Highlight', 'editable note', code)).toBe('Highlight works in notes only')
    expect(whyNot('Highlight', 'editable note', reading)).toContain('reading only')
    expect(whyNot('Peek', 'code', note)).toBe('Peek works in code files only')
  })
})
