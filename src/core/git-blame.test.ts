import { describe, expect, it } from 'vitest'
import { ago, isUncommitted, parseBlame } from './git-blame'

const A = 'a'.repeat(40)
const NONE = '0'.repeat(40)

const OUTPUT = [
  `${A} 1 1 2`,
  'author Ada Lovelace',
  'author-mail <ada@example.com>',
  'author-time 1700000000',
  'summary first of all',
  'filename old-name.ts',
  '\tconst a = 1',
  // The second line of the same commit carries its hash and nothing else.
  `${A} 2 2`,
  '\tconst b = 2',
  `${NONE} 3 3 1`,
  'author Not Committed Yet',
  'author-time 1700000500',
  'summary Version of file.ts from file.ts',
  'filename file.ts',
  '\t',
  ''
].join('\n')

describe('parseBlame', () => {
  it('gives every line its commit, including those git names by hash alone', () => {
    const lines = parseBlame(OUTPUT)
    expect(lines).toHaveLength(3)
    expect(lines[0]).toEqual({
      hash: A,
      author: 'Ada Lovelace',
      time: 1700000000,
      subject: 'first of all',
      path: 'old-name.ts'
    })
    expect(lines[1]).toEqual(lines[0])
  })

  it('knows a line that has not been committed', () => {
    expect(parseBlame(OUTPUT).map(isUncommitted)).toEqual([false, false, true])
  })

  it('is empty for no output', () => {
    expect(parseBlame('')).toEqual([])
  })
})

describe('ago', () => {
  const now = 1_700_000_000
  it.each([
    [10, 'just now'],
    [60, '1 minute ago'],
    [3 * 3600, '3 hours ago'],
    [8 * 24 * 3600, '1 week ago'],
    [800 * 24 * 3600, '2 years ago'],
    [-50, 'just now']
  ])('%d seconds back reads %s', (seconds, text) => {
    expect(ago(now - seconds, now)).toBe(text)
  })
})
