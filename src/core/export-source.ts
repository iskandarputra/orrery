import { extname } from './paths'
import type { DocumentKind } from './document-kind'

/**
 * What to hand the exporter, which reads markdown.
 *
 * A source file went to it as it was, so a `# comment` printed as a heading and
 * every newline inside a function was lost. Code goes as one fenced block, with
 * a fence longer than any run of backticks in the file so that none ends it.
 */
export function markdownForExport(kind: DocumentKind, fileName: string, text: string): string {
  if (kind !== 'code') return text
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const fence = '`'.repeat(longest + 1)
  return `${fence}${extname(fileName).replace('.', '')}\n${text.replace(/\n$/, '')}\n${fence}\n`
}
