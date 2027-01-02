import {
  LanguageDescription,
  LanguageSupport,
  StreamLanguage,
  type StreamParser
} from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EXTRA_LANGUAGES, type LanguageRules } from '@core/extra-languages'

interface State {
  /** What ends the comment or string this line started inside. */
  until: string | null
  as: 'comment' | 'string'
}

/** A highlighter from a description: comments, strings, numbers and words. */
export function parserFor(name: string, rules: LanguageRules): StreamParser<State> {
  const fold = (word: string): string => (rules.anyCase ? word.toLowerCase() : word)
  const keywords = new Set(rules.keywords.split(' ').map(fold))
  const extra = (rules.wordExtra ?? '').replace(/[\]\\^-]/g, '\\$&')
  const word = new RegExp(`^[\\p{L}_${extra}][\\p{L}\\p{N}_${extra}]*`, 'u')
  const quotes = rules.quotes ?? []

  const toEnd = (
    stream: Parameters<StreamParser<State>['token']>[0],
    state: State
  ): State['as'] => {
    const { as, until } = state
    while (!stream.eol()) {
      if (stream.match(until!)) {
        state.until = null
        return as
      }
      // A backslash keeps the quote after it from ending the string.
      if (as === 'string' && stream.peek() === '\\') stream.next()
      stream.next()
    }
    // Only a long quote runs over a line. An unmatched short one is a typo or an
    // apostrophe, and should not colour the rest of the file.
    if (as === 'string' && until!.length === 1) state.until = null
    return as
  }

  return {
    name,
    startState: () => ({ until: null, as: 'comment' }),
    copyState: (state) => ({ ...state }),
    token(stream, state) {
      if (state.until) return toEnd(stream, state)
      if (stream.eatSpace()) return null
      // Before the line comment: Nim opens a block with `#[`.
      if (rules.block && stream.match(rules.block[0])) {
        state.until = rules.block[1]
        state.as = 'comment'
        return toEnd(stream, state)
      }
      if (rules.line?.some((mark) => stream.match(mark))) {
        stream.skipToEnd()
        return 'comment'
      }
      const quote = quotes.find((mark) => stream.match(mark))
      if (quote) {
        state.until = quote
        state.as = 'string'
        return toEnd(stream, state)
      }
      if (stream.match(/^(0[xXbBoO][\da-fA-F_]+|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?)/)) {
        return 'number'
      }
      const found = stream.match(word) as RegExpMatchArray | null
      if (found) {
        if (keywords.has(fold(found[0]))) return 'keyword'
        if (stream.match(/^\s*\(/, false)) return 'variableName.function'
        return /^\p{Lu}/u.test(found[0]) && !rules.anyCase ? 'typeName' : 'variableName'
      }
      stream.next()
      return null
    },
    languageData: {
      commentTokens: {
        ...(rules.line && { line: rules.line[0]!.trim() }),
        ...(rules.block && { block: { open: rules.block[0], close: rules.block[1] } })
      }
    }
  }
}

function escape(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const extras = EXTRA_LANGUAGES.map(({ name, extensions, files, alias, like, rules }) =>
  LanguageDescription.of({
    name,
    extensions: extensions.split(' '),
    alias: alias?.split(' ') ?? [],
    ...(files && { filename: new RegExp(`^(${files.split(' ').map(escape).join('|')})$`) }),
    load: async () => {
      if (rules) return new LanguageSupport(StreamLanguage.define(parserFor(name, rules)))
      return languages.find((language) => language.name === like)!.load()
    }
  })
)

/** Every language the editor can colour. The ones it came with are asked first. */
export const allLanguages: readonly LanguageDescription[] = [...languages, ...extras]
