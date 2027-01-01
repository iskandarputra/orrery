/**
 * The commits that changed one file, newest first.
 *
 * The path comes with each, because `--follow` reads past a rename and the
 * older commits know the file by its older name. Asking git for the new name in
 * an old commit answers with an empty file.
 */
export interface FileCommit {
  hash: string
  author: string
  /** Relative, as git words it: "3 weeks ago". */
  date: string
  subject: string
  path: string
}

const RECORD = '\x1e'
const FIELD = '\x1f'

export const FILE_HISTORY_FORMAT = '%x1e' + ['%H', '%an', '%ar', '%s'].join('%x1f')

/** Parse `git log --follow --name-only` in the format above. */
export function parseFileHistory(stdout: string): FileCommit[] {
  return stdout.split(RECORD).flatMap((record) => {
    const [head, ...rest] = record.split('\n')
    const [hash, author, date, subject] = (head ?? '').split(FIELD)
    const path = rest.find((line) => line !== '')
    if (!hash || !path) return []
    return [{ hash, author: author ?? '', date: date ?? '', subject: subject ?? '', path }]
  })
}
