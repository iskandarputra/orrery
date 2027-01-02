import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { highlightTree, tagHighlighter, tags } from '@lezer/highlight'
import { describe, expect, it } from 'vitest'
import { EXTRA_LANGUAGES } from '@core/extra-languages'
import { EXTERNAL_SERVERS } from '@core/lsp-external'
import { allLanguages } from './languages'

const KINDS = tagHighlighter([
  { tag: tags.comment, class: 'comment' },
  { tag: tags.string, class: 'string' },
  { tag: tags.keyword, class: 'keyword' },
  { tag: tags.number, class: 'number' }
])

/** Each coloured piece of `text`, as `kind:piece`. */
async function colours(file: string, text: string): Promise<string[]> {
  const found = LanguageDescription.matchFilename(allLanguages, file)
  if (!found) throw new Error(`no language for ${file}`)
  const { language } = await found.load()
  const out: string[] = []
  highlightTree(language.parser.parse(text), KINDS, (from, to, kind) =>
    out.push(`${kind}:${text.slice(from, to)}`)
  )
  return out
}

describe('the languages added to the editor', () => {
  it.each(EXTRA_LANGUAGES.map((l) => [l.name, l] as const))('%s loads', async (_name, extra) => {
    expect(Boolean(extra.like)).not.toBe(Boolean(extra.rules))
    const file = `a.${extra.extensions.split(' ')[0]}`
    const found = LanguageDescription.matchFilename(allLanguages, file)
    expect(found?.name).toBe(extra.name)
    expect((await found!.load()).language).toBeDefined()
  })

  it('takes no extension from a language that was there already', () => {
    const taken = new Set(languages.flatMap((l) => l.extensions))
    const ours = EXTRA_LANGUAGES.flatMap((l) => l.extensions.split(' '))
    expect(ours.filter((e) => taken.has(e))).toEqual([])
    expect(new Set(ours).size).toBe(ours.length)
  })

  it('colours every file a language server is known for', () => {
    const files = EXTERNAL_SERVERS.flatMap((s) => s.files.split(' ')).map((f) => {
      const name = f.split(':')[0]!
      return name.startsWith('.') ? `a${name}` : name
    })
    const plain = files.filter((f) => !LanguageDescription.matchFilename(allLanguages, f))
    expect(plain).toEqual([])
  })
})

describe('a described language', () => {
  it('tells comments, strings, numbers and words apart', async () => {
    expect(await colours('a.zig', 'const x = 42; // const\nconst s = "a \\" const";')).toEqual([
      'keyword:const',
      'number:42',
      'comment:// const',
      'keyword:const',
      'string:"a \\" const"'
    ])
  })

  it('follows a comment and a long string over lines', async () => {
    const hcl = await colours('a.tf', '/* data\ndata */ data')
    expect(hcl.at(-1)).toBe('keyword:data')
    expect(hcl.filter((c) => c.startsWith('keyword'))).toHaveLength(1)
    const ex = await colours('a.ex', '"""\ndef\n"""\ndef')
    expect(ex.filter((c) => c.startsWith('keyword'))).toEqual(['keyword:def'])
  })

  it('does not let one stray quote colour the rest of the file', async () => {
    expect(await colours('a.fish', "echo it's\nend")).toContain('keyword:end')
  })

  it('knows a Makefile and a justfile by name', async () => {
    expect(await colours('Makefile', 'include a.mk # b')).toEqual([
      'keyword:include',
      'comment:# b'
    ])
    expect(await colours('justfile', 'set shell')).toContain('keyword:set')
  })
})
