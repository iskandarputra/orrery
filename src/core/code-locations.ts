/**
 * Places in code, as a language server names them.
 *
 * Five questions, one shape of answer. The protocol lets a server reply with a
 * single location, a list of them, or a list of links that carry the same thing
 * under other names, and which one arrives depends on the server and not on
 * what was asked.
 */

export type LocationKind =
  'definition' | 'typeDefinition' | 'sourceDefinition' | 'implementation' | 'references'

/** Counted from zero, as the protocol does. */
export interface RawLocation {
  uri: string
  line: number
  character: number
  /** Where the name ends, when that is on the same line. */
  endCharacter: number
}

/** A location with the line it is on, which is what a list of them shows. */
export interface CodeLocation {
  path: string
  line: number
  character: number
  endCharacter: number
  text: string
}

interface Range {
  start?: { line?: number; character?: number }
  end?: { line?: number; character?: number }
}

export function parseLocations(result: unknown): RawLocation[] {
  const list = Array.isArray(result) ? result : [result]
  const seen = new Set<string>()
  return list.flatMap((raw: unknown) => {
    if (!raw || typeof raw !== 'object') return []
    const link = raw as {
      uri?: unknown
      range?: Range
      targetUri?: unknown
      targetSelectionRange?: Range
      targetRange?: Range
    }
    const uri = link.uri ?? link.targetUri
    const range = link.range ?? link.targetSelectionRange ?? link.targetRange
    if (typeof uri !== 'string' || !range?.start) return []
    const line = range.start.line ?? 0
    const character = range.start.character ?? 0
    // A file that belongs to two projects is answered for once by each.
    const key = `${uri}:${line}:${character}`
    if (seen.has(key)) return []
    seen.add(key)
    const sameLine = range.end?.line === line
    return [
      {
        uri,
        line,
        character,
        endCharacter: sameLine ? (range.end?.character ?? character) : character
      }
    ]
  })
}

/** Locations by file, in the order the files first came up. */
export function groupByFile(locations: CodeLocation[]): { path: string; items: CodeLocation[] }[] {
  const groups = new Map<string, CodeLocation[]>()
  for (const location of locations) {
    const items = groups.get(location.path)
    if (items) items.push(location)
    else groups.set(location.path, [location])
  }
  return [...groups].map(([path, items]) => ({
    path,
    items: items.sort((a, b) => a.line - b.line || a.character - b.character)
  }))
}
