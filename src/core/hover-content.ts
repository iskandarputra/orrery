import { Lexer, type Token, type Tokens } from 'marked'

/**
 * What a language server says about a name, as plain values.
 *
 * Servers answer in markdown. It is taken apart here and never turned into
 * markup: the page is given words, and which of them are code, so nothing in a
 * server's answer can become an element of its own.
 */
export interface HoverSpan {
  text: string
  style?: 'code' | 'strong' | 'em'
  /** Web addresses only. A link into the project is shown as its label. */
  href?: string
}

export type HoverBlock =
  /** `lang` is null when nobody named one. */
  { kind: 'code'; lang: string | null; text: string } | { kind: 'text'; spans: HoverSpan[] }

const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  // Pyright indents with these. They stay unbreakable, so the indent survives.
  '&nbsp;': '\u00a0'
}

function decode(text: string): string {
  return text.replace(/&(?:lt|gt|amp|quot|nbsp|#39);/g, (entity) => ENTITIES[entity]!)
}

function inline(tokens: Token[], inherited: Omit<HoverSpan, 'text'> = {}): HoverSpan[] {
  return tokens.flatMap((token): HoverSpan[] => {
    switch (token.type) {
      case 'image':
        // The CSS and HTML servers put a 1,300 character `data:` picture in
        // front of every property's browser support.
        return []
      case 'br':
        return [{ text: '\n' }]
      case 'codespan':
        return [{ ...inherited, text: token.text as string, style: 'code' }]
      case 'strong':
      case 'em':
        return inline(token.tokens ?? [], { ...inherited, style: token.type })
      case 'link': {
        const { href, tokens: label } = token as Tokens.Link
        return inline(label, /^https?:\/\//i.test(href) ? { ...inherited, href } : inherited)
      }
      default:
        if ('tokens' in token && token.tokens) return inline(token.tokens, inherited)
        // `Vec<T>` in prose arrives as an html token, and is a type.
        return [{ ...inherited, text: decode('text' in token ? String(token.text) : token.raw) }]
    }
  })
}

/** Without the space a dropped picture or a hard break leaves at either end. */
function paragraph(spans: HoverSpan[]): HoverBlock[] {
  const said = (span: HoverSpan): boolean => span.text.trim() !== ''
  const kept = spans.slice(spans.findIndex(said), spans.findLastIndex(said) + 1)
  if (kept.length === 0) return []
  const last = kept.length - 1
  kept[0] = { ...kept[0]!, text: kept[0]!.text.replace(/^[ \n]+/, '') }
  kept[last] = { ...kept[last]!, text: kept[last]!.text.replace(/[ \n]+$/, '') }
  return [{ kind: 'text', spans: kept }]
}

function blocks(tokens: Token[]): HoverBlock[] {
  return tokens.flatMap((token): HoverBlock[] => {
    switch (token.type) {
      case 'space':
      case 'hr':
      case 'def':
        return []
      case 'code': {
        const { lang, text } = token as Tokens.Code
        return [{ kind: 'code', lang: lang?.trim().split(/[\s,]/)[0] || null, text }]
      }
      case 'list': {
        const { ordered, start, items } = token as Tokens.List
        return items.flatMap((item, i) => {
          const [first, ...rest] = blocks(item.tokens)
          const mark = ordered ? `${Number(start || 1) + i}. ` : '• '
          if (first?.kind !== 'text') return [...(first ? [first] : []), ...rest]
          return [{ kind: 'text', spans: [{ text: mark }, ...first.spans] }, ...rest]
        })
      }
      case 'blockquote':
        return blocks(token.tokens ?? [])
      case 'heading':
        return paragraph(inline(token.tokens ?? [], { style: 'strong' }))
      case 'paragraph':
      case 'text':
        return paragraph(inline([token]))
      default:
        // A table, mostly: its source is legible and worth more than nothing.
        return paragraph([{ text: token.raw.trim() }])
    }
  })
}

/**
 * Read `Hover.contents`, which the protocol allows in four shapes: markup with
 * its kind, a bare markdown string, code with its language, or a list of the
 * last two. Older servers still send the older forms.
 */
export function parseHover(contents: unknown): HoverBlock[] {
  if (Array.isArray(contents)) return contents.flatMap(parseHover)
  if (typeof contents === 'string') return blocks(new Lexer().lex(contents))
  if (!contents || typeof contents !== 'object') return []
  const { kind, language, value } = contents as Record<string, unknown>
  if (typeof value !== 'string' || !value.trim()) return []
  if (typeof language === 'string') return [{ kind: 'code', lang: language || null, text: value }]
  // Not markdown, so an asterisk or an underscore in it is only itself.
  if (kind === 'plaintext') return [{ kind: 'text', spans: [{ text: value.trim() }] }]
  return blocks(new Lexer().lex(value))
}
