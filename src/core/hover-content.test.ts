import { describe, expect, it } from 'vitest'
import { parseHover } from './hover-content'

const markdown = (value: string): unknown => ({ kind: 'markdown', value })
const words = (value: unknown): string =>
  parseHover(value)
    .map((b) => (b.kind === 'code' ? b.text : b.spans.map((s) => s.text).join('')))
    .join('\n')

describe('parseHover', () => {
  // The answers below are what the shipped servers really sent.
  it('keeps the signature as code, with the language the server named', () => {
    expect(
      parseHover(
        markdown(
          '\n```typescript\nfunction dialectFor(provider: string): Dialect\n```\nPick a **dialect**.\n\n*@param* `provider` — the name  '
        )
      )
    ).toEqual([
      {
        kind: 'code',
        lang: 'typescript',
        text: 'function dialectFor(provider: string): Dialect'
      },
      {
        kind: 'text',
        spans: [{ text: 'Pick a ' }, { text: 'dialect', style: 'strong' }, { text: '.' }]
      },
      {
        kind: 'text',
        spans: [
          { text: '@param', style: 'em' },
          { text: ' ' },
          { text: 'provider', style: 'code' },
          { text: ' — the name' }
        ]
      }
    ])
  })

  it('undoes the escapes Pyright puts in a docstring', () => {
    expect(words(markdown('---\nArgs:  \n&nbsp;&nbsp;a: number\\_of\\_things'))).toBe(
      'Args:\n\u00a0\u00a0a: number_of_things'
    )
  })

  it('leaves out pictures, and keeps what was beside them', () => {
    expect(
      words(markdown('![icon](data:image/svg+xml;base64,AAAA) _Widely available_\n\n&lt;color&gt;'))
    ).toBe('Widely available\n<color>')
  })

  it('links to the web and nowhere else', () => {
    const [block] = parseHover('[MDN](https://a.test/x) [here](file:///a.ts) [no](javascript:x)')
    expect(block).toEqual({
      kind: 'text',
      spans: [
        { text: 'MDN', href: 'https://a.test/x' },
        { text: ' ' },
        { text: 'here' },
        { text: ' ' },
        { text: 'no' }
      ]
    })
  })

  it('reads the older shapes: a list of strings and code with its language', () => {
    expect(parseHover([{ language: 'html', value: '<a class="b">' }, 'Specificity'])).toEqual([
      { kind: 'code', lang: 'html', text: '<a class="b">' },
      { kind: 'text', spans: [{ text: 'Specificity' }] }
    ])
  })

  it('takes plain text as it is', () => {
    expect(words({ kind: 'plaintext', value: 'a * b * c_d_' })).toBe('a * b * c_d_')
  })

  it('marks list items, and keeps a type in prose', () => {
    expect(words('- one\n- Vec<T>\n\n3. three')).toBe('• one\n• Vec<T>\n3. three')
  })

  it('has nothing to show for an empty answer', () => {
    for (const empty of [null, '', [], {}, markdown('  '), markdown('---')]) {
      expect(parseHover(empty)).toEqual([])
    }
  })
})
