/**
 * Who last changed each line of a file, from `git blame --porcelain`.
 *
 * The porcelain form describes a commit in full the first time it comes up and
 * by its hash alone after that, so the descriptions have to be kept.
 */

export interface BlameLine {
  hash: string
  author: string
  /** Seconds since 1970. */
  time: number
  subject: string
  /** What the file was called in that commit, from the top of the repository. */
  path: string
}

/** What git calls a line that is not in any commit yet. */
const UNCOMMITTED = /^0+$/

export function isUncommitted(line: BlameLine): boolean {
  return UNCOMMITTED.test(line.hash)
}

export function parseBlame(stdout: string): BlameLine[] {
  const commits = new Map<string, BlameLine>()
  const out: BlameLine[] = []
  let current: BlameLine | null = null
  for (const line of stdout.split('\n')) {
    // The line of the file itself, always last and always behind a tab.
    if (line.startsWith('\t')) {
      if (current) out.push(current)
      continue
    }
    const header = /^([0-9a-f]{40,64}) \d+ \d+/.exec(line)
    if (header) {
      const hash = header[1]!
      current = commits.get(hash) ?? { hash, author: '', time: 0, subject: '', path: '' }
      commits.set(hash, current)
      continue
    }
    if (!current) continue
    const space = line.indexOf(' ')
    const key = space === -1 ? line : line.slice(0, space)
    const value = space === -1 ? '' : line.slice(space + 1)
    if (key === 'author') current.author = value
    else if (key === 'author-time') current.time = Number(value) || 0
    else if (key === 'summary') current.subject = value
    else if (key === 'filename') current.path = value
  }
  return out
}

const UNITS: [number, string][] = [
  [365 * 24 * 3600, 'year'],
  [30 * 24 * 3600, 'month'],
  [7 * 24 * 3600, 'week'],
  [24 * 3600, 'day'],
  [3600, 'hour'],
  [60, 'minute']
]

/** "3 weeks ago", in one unit: the column is narrow and the tooltip has the date. */
export function ago(time: number, now: number): string {
  const seconds = Math.max(0, now - time)
  for (const [size, unit] of UNITS) {
    const n = Math.floor(seconds / size)
    if (n >= 1) return `${n} ${unit}${n === 1 ? '' : 's'} ago`
  }
  return 'just now'
}
