import { describe, expect, it } from 'vitest'
import { markdownForExport } from './export-source'

describe('markdownForExport', () => {
  it('leaves a note as it is', () => {
    expect(markdownForExport('markdown', 'a.md', '# Title\n')).toBe('# Title\n')
  })

  it('fences code, so a comment does not become a heading', () => {
    expect(markdownForExport('code', 'a.py', '# comment\nx = 1\n')).toBe(
      '```py\n# comment\nx = 1\n```\n'
    )
  })

  it('is not ended early by backticks in the code', () => {
    const out = markdownForExport('code', 'a.ts', 'const md = "````"\n')
    expect(out.startsWith('`````ts\n')).toBe(true)
    expect(out.endsWith('\n`````\n')).toBe(true)
  })
})
