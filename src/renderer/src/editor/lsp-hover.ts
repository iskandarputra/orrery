import { hoverTooltip, type EditorView, type Tooltip } from '@codemirror/view'
import { LanguageDescription } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import type { Extension } from '@codemirror/state'
import type { HoverBlock } from '@core/hover-content'
import { serverForFile } from '@core/lsp-servers'
import { basename } from '@core/paths'
import { invoke } from '@/services/client'
import { findLanguage } from './code-language'
import { docPathFacet } from './doc-context'
import { coloursFor } from './highlight-code'
import { offsetToPosition } from './lsp-position'

async function codeBlock(text: string, lang: string | null, path: string): Promise<HTMLElement> {
  const pre = document.createElement('pre')
  pre.className = 'cm-or-hover__code'
  // A fence that names no language is about the file being read.
  const language = lang
    ? LanguageDescription.matchLanguageName(languages, lang, false)
    : findLanguage(basename(path))
  let at = 0
  for (const { from, to, cls } of await coloursFor(text, language)) {
    const el = document.createElement('span')
    el.className = cls
    el.textContent = text.slice(from, to)
    pre.append(text.slice(at, from), el)
    at = to
  }
  pre.append(text.slice(at))
  return pre
}

const TAGS = { code: 'code', strong: 'strong', em: 'em' } as const

/** Built a node at a time from text: the server's words are never markup. */
async function render(block: HoverBlock, path: string): Promise<HTMLElement> {
  if (block.kind === 'code') return codeBlock(block.text, block.lang, path)
  const p = document.createElement('p')
  for (const { text, style, href } of block.spans) {
    let node: Node = document.createTextNode(text)
    if (style) {
      const el = document.createElement(TAGS[style])
      el.append(node)
      node = el
    }
    if (href) {
      const a = document.createElement('a')
      // A new window is what main turns into the system browser.
      a.target = '_blank'
      a.href = href
      a.append(node)
      node = a
    }
    p.append(node)
  }
  return p
}

/** Documentation on hover, from the language server. */
export function lspHover(): Extension {
  return hoverTooltip(async (view: EditorView, pos: number): Promise<Tooltip | null> => {
    const path = view.state.facet(docPathFacet)
    if (!path || !serverForFile(path)) return null

    const { line, character } = offsetToPosition(view.state, pos)
    let parts: HTMLElement[]
    try {
      const blocks = await invoke('lsp:hover', { path, line, character })
      // Coloured before it is shown, so it never appears in one colour first.
      parts = await Promise.all(blocks.map((block) => render(block, path)))
    } catch {
      return null
    }
    if (parts.length === 0) return null
    // The document can move while the request is out; anchoring to the
    // position asked about keeps the tooltip beside what was hovered.
    return {
      pos,
      above: true,
      create: () => {
        const dom = document.createElement('div')
        dom.className = 'cm-or-hover'
        dom.append(...parts)
        return { dom }
      }
    }
  })
}
