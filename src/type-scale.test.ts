import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = (name: string): string =>
  readFileSync(join(__dirname, 'renderer/src/styles', name), 'utf-8')

describe('the type scale', () => {
  it('has five sizes, none under 12px', () => {
    const sizes = [...css('tokens.css').matchAll(/--or-text-\w+: (\d+)px/g)].map((m) =>
      Number(m[1])
    )
    expect(sizes).toHaveLength(5)
    expect(Math.min(...sizes)).toBe(12)
  })

  it.each(['global.css', 'editor.css'])('is the only source of pixel sizes in %s', (name) => {
    const text = css(name)
    expect(text).toContain('var(--or-text-')
    expect(text.match(/font-size:\s*[\d.]+px/g) ?? []).toEqual([])
  })
})
