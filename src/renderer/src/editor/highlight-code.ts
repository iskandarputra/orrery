import type { LanguageDescription } from '@codemirror/language'
import { highlightTree } from '@lezer/highlight'
import { markdownHighlight } from './theme'

export interface Colour {
  from: number
  to: number
  cls: string
}

/**
 * The editor's own colours for code that is not in an editor: the peek and the
 * hover. Nothing when there is no grammar for it, or it would not load.
 */
export async function coloursFor(
  text: string,
  language: LanguageDescription | null
): Promise<Colour[]> {
  const support = await language?.load().catch(() => null)
  const colours: Colour[] = []
  if (support) {
    highlightTree(support.language.parser.parse(text), markdownHighlight, (from, to, cls) =>
      colours.push({ from, to, cls })
    )
  }
  return colours
}
