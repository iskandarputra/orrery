import { describe, expect, it } from 'vitest'
import { groupByFile, parseLocations, type CodeLocation } from './code-locations'

const range = (line: number, from: number, to: number): object => ({
  start: { line, character: from },
  end: { line, character: to }
})

describe('parseLocations', () => {
  it('reads one location, a list of them, and a list of links', () => {
    const one = { uri: 'file:///a.ts', range: range(2, 4, 9) }
    const link = { targetUri: 'file:///b.ts', targetSelectionRange: range(7, 1, 3) }
    const a = { uri: 'file:///a.ts', line: 2, character: 4, endCharacter: 9 }
    expect(parseLocations(one)).toEqual([a])
    expect(parseLocations([one, link])).toEqual([
      a,
      { uri: 'file:///b.ts', line: 7, character: 1, endCharacter: 3 }
    ])
  })

  it('points at the name in a link, not at the whole declaration', () => {
    const link = {
      targetUri: 'file:///b.ts',
      targetRange: { start: { line: 1, character: 0 }, end: { line: 40, character: 1 } },
      targetSelectionRange: range(3, 9, 14)
    }
    expect(parseLocations([link])[0]?.line).toBe(3)
  })

  it('lists a place once when two projects both answer with it', () => {
    const one = { uri: 'file:///a.ts', range: range(2, 4, 9) }
    expect(parseLocations([one, one])).toHaveLength(1)
  })

  it('is empty for no answer, and for an answer it cannot read', () => {
    expect(parseLocations(null)).toEqual([])
    expect(
      parseLocations([{ uri: 'file:///a.ts' }, 'nonsense', { range: range(0, 0, 1) }])
    ).toEqual([])
  })
})

describe('groupByFile', () => {
  const at = (path: string, line: number): CodeLocation => ({
    path,
    line,
    character: 0,
    endCharacter: 1,
    text: ''
  })

  it('keeps the order of the files and sorts the lines within each', () => {
    const groups = groupByFile([at('/b', 9), at('/a', 1), at('/b', 2)])
    expect(groups.map((g) => [g.path, g.items.map((i) => i.line)])).toEqual([
      ['/b', [2, 9]],
      ['/a', [1]]
    ])
  })
})
