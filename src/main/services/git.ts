import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { parseDiffHunks, type LineChange } from '@core/git-diff'
import { EMPTY_STATUS, parseGitStatus, type GitStatus } from '@core/git-status'
import {
  countLines,
  parseNumstat,
  type DiffStat,
  type DiffStats,
  type DiffStatsByPath
} from '@core/git-numstat'
import { EMPTY_DIFF, parseUnifiedDiff, type FileDiff } from '@core/unified-diff'
import { parseGitLog, type Commit } from '@core/git-graph'
import { EMPTY_COMMIT_DETAIL, parseCommitDetail, type CommitDetail } from '@core/commit-detail'
import { parseBlame, type BlameLine } from '@core/git-blame'
import { FILE_HISTORY_FORMAT, parseFileHistory, type FileCommit } from '@core/git-file-history'

const run = promisify(execFile)

/** A diff this large is not something a gutter can usefully draw. */
const MAX_OUTPUT = 2 * 1024 * 1024
/** Git on a cold cache is slow; a hung one must not wedge the editor. */
const TIMEOUT_MS = 5000
/**
 * An untracked file bigger than this is not counted line by line.
 *
 * Its lines are all insertions, so the only way to know how many is to read it,
 * and reading a 50 MB export to put a number beside its name is a bad trade —
 * especially when the number would be too big to read anyway. Reported as
 * binary instead, which is the honest "lines do not describe this".
 */
const MAX_UNTRACKED_BYTES = 2 * 1024 * 1024

/**
 * Line-level git status for a single file, for the editor gutter.
 *
 * `execFile` with an argument vector, never `exec` and never a shell: a file
 * path is user data, and the vault is full of names with spaces, quotes and
 * `$` in them.
 *
 * Every failure means the same thing to the caller — draw no gutter — so they
 * collapse to an empty result rather than an error: no git on PATH, not a
 * repository, a file outside the work tree, an untracked file, a timeout.
 */
export class GitService {
  /**
   * Run git inside a working tree.
   *
   * Always `execFile` with an argument vector, never a shell: paths and commit
   * messages are user data, and a vault is full of names with spaces, quotes
   * and `$` in them.
   *
   * `--no-optional-locks` on everything, because the panel now re-reads status
   * whenever `.git/index` changes, and a plain read writes it. Measured on git
   * 2.53 against a repository with two files touched: `git status` rewrote the
   * index, a second `git status` with nothing else touched rewrote it again
   * (files changed within the index's own second are checked afresh every
   * time), and `git diff --numstat` rewrote it too. Each write would have
   * started another read. The flag only drops the refresh git does on the
   * side; a stage or a commit takes the lock it needs regardless.
   */
  private async git(
    cwd: string,
    args: string[],
    limits: { timeout?: number; maxBuffer?: number } = {}
  ): Promise<string> {
    const { stdout } = await run('git', ['--no-pager', '--no-optional-locks', ...args], {
      cwd,
      timeout: TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT,
      ...limits
    })
    return stdout
  }

  /**
   * Working-tree status for the whole repository.
   *
   * Resolves to an empty status rather than throwing when git cannot answer —
   * no git installed, not a repository, a timeout. The panel then shows nothing
   * rather than an error, which is the honest rendering of "there is no
   * repository here".
   */
  async status(rootPath: string): Promise<GitStatus> {
    try {
      // -z so paths with newlines or quotes arrive verbatim; --untracked-files=all
      // so a new folder lists its files rather than just itself.
      const stdout = await this.git(rootPath, [
        'status',
        '--porcelain=v2',
        '--branch',
        '-z',
        '--untracked-files=all'
      ])
      return parseGitStatus(stdout)
    } catch {
      return EMPTY_STATUS
    }
  }

  /**
   * Which of these paths git is told to ignore.
   *
   * `check-ignore` answers for the paths it is given rather than listing every
   * ignored file in the repository, which is what makes this cheap enough to
   * ask on every directory the tree opens: the question is only ever about the
   * dozen entries somebody just expanded.
   *
   * `-z` on both sides, because a path may contain a newline and the
   * line-delimited form would split it into two paths that do not exist. And
   * the command exits 1 when *nothing* matched, which is a perfectly ordinary
   * answer here rather than a failure, so the exit code is ignored and the
   * output is read either way.
   */
  async ignored(rootPath: string, paths: string[]): Promise<string[]> {
    if (paths.length === 0) return []
    try {
      // Down stdin, not the argument vector: `-z` is refused with anything
      // else ("only makes sense with --stdin"), and without it a path with a
      // newline or a quote in it comes back escaped and has to be un-escaped
      // again. Stdin also has no length limit, so a directory of any size is
      // one question rather than a series of them.
      const stdout = await this.gitWithInput(
        rootPath,
        ['check-ignore', '--stdin', '-z'],
        paths.join('\0')
      )
      return stdout.split('\0').filter((path) => path !== '')
    } catch {
      // No git, not a repository, a timeout: show everything. A tree that hid
      // entries because git could not be asked would be lying about the
      // folder, which is worse than showing a file somebody wanted hidden.
      return []
    }
  }

  /**
   * Run git with something on its standard input.
   *
   * `execFile` promisified gives no way to write to the child, and it treats a
   * non-zero exit as a rejection — which `check-ignore` returns whenever
   * *nothing* matched. That is an ordinary answer, and it is carried on stdout
   * either way, so the output is taken whenever there is any.
   */
  private gitWithInput(cwd: string, args: string[], input: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = execFile(
        'git',
        ['--no-pager', '--no-optional-locks', ...args],
        { cwd, timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT },
        (err, stdout) => {
          if (typeof stdout === 'string') resolve(stdout)
          else reject(err instanceof Error ? err : new Error('git failed'))
        }
      )
      /**
       * A child that has already gone is not an exception.
       *
       * If git exits before it has read all of this, the pipe closes under the
       * write and Node emits `EPIPE` on the stream. With nothing listening that
       * is an unhandled `error` on an EventEmitter, which takes the whole main
       * process down: the packaged app opened, showed "A JavaScript error
       * occurred in the main process", and quit.
       *
       * The `try/catch` around the caller cannot help, because this arrives as
       * an event rather than as a rejected promise. It needs a listener, here.
       *
       * Reaching it takes two things at once, which is why it survived: git has
       * to exit early, as it does immediately in a folder that is not a
       * repository, and the input has to be longer than the pipe will hold, so
       * that a write is still outstanding when the far end closes. A vault with
       * a few dozen entries at the top never got there. A folder with thousands
       * did.
       *
       * Ignoring it is right rather than merely convenient. Whatever git
       * decided is already on its way to the callback above, which resolves
       * with the output or rejects with the error. This event says only that
       * the rest of the question went unheard by a process that had stopped
       * listening.
       */
      child.stdin?.on('error', () => {})
      child.stdin?.end(input)
    })
  }

  /**
   * How much each changed file changed, for both sides of the working tree.
   *
   * Separate from `status` rather than folded into it. Status is what the panel
   * cannot draw a row without; this is a number *on* a row, it costs two more
   * git processes plus a read per new file, and a repository where it fails
   * should still list its changes. Keeping them apart is what lets the counts
   * be missing without the panel being empty.
   *
   * Untracked files are counted here rather than by git, which has nothing to
   * compare them against and so says nothing about them — see `countLines`.
   */
  async diffStats(rootPath: string, untracked: string[] = []): Promise<DiffStats> {
    const side = async (args: string[]): Promise<DiffStatsByPath> => {
      try {
        return parseNumstat(await this.git(rootPath, args))
      } catch {
        return {}
      }
    }

    const [staged, unstaged, newFiles] = await Promise.all([
      side(['diff', '--cached', '--numstat', '-z']),
      // `diff-files`, not `diff`: the porcelain refreshes the index on its way
      // out and writes it, `--no-optional-locks` or not (measured on 2.53), and
      // this runs every time the index changes. The plumbing compares the same
      // two sides and writes nothing.
      side(['diff-files', '--numstat', '-z']),
      this.untrackedStats(rootPath, untracked)
    ])

    // A new file's lines belong to whichever side it is listed on, and git
    // stages an untracked file whole — so the same count is right for both.
    return { staged: { ...staged, ...newFiles }, unstaged: { ...unstaged, ...newFiles } }
  }

  /** Insertions for files git will not diff, read one at a time and in parallel. */
  private async untrackedStats(rootPath: string, paths: string[]): Promise<DiffStatsByPath> {
    const entries = await Promise.all(
      paths.map(async (path): Promise<[string, DiffStat] | null> => {
        try {
          const content = await readFile(join(rootPath, path))
          if (content.byteLength > MAX_UNTRACKED_BYTES || content.includes(0)) {
            return [path, { insertions: 0, deletions: 0, binary: true }]
          }
          return [
            path,
            { insertions: countLines(content.toString('utf-8')), deletions: 0, binary: false }
          ]
        } catch {
          // Deleted between the status read and this one, or unreadable. A
          // missing count is a row without a number, not a failure.
          return null
        }
      })
    )
    return Object.fromEntries(entries.filter((e) => e !== null))
  }

  /**
   * The diff for one file, as the source-control panel shows it.
   *
   * `staged` picks which side to look at: the index against HEAD, or the
   * working tree against the index — the same split the panel groups by.
   *
   * An untracked file has nothing in git to compare against, so it is diffed
   * against /dev/null with `--no-index`, which renders it as an all-addition
   * file. That command exits 1 when there is a difference, which is the normal
   * case here, so its failure carries the output we want.
   */
  /**
   * The two sides of a diff, in full.
   *
   * A hunk only describes what changed, which is not enough to put two files
   * side by side — the unchanged stretches have to be rendered too. So the
   * whole of each side is read: for a staged diff that is HEAD against the
   * index, and for a working-tree diff the index against the file on disk.
   *
   * A missing side is empty rather than an error: that is exactly what an added
   * or deleted file looks like, and it is the common case, not a fault.
   */
  async fileContents(
    rootPath: string,
    path: string,
    staged: boolean,
    commit?: string
  ): Promise<{ old: string; new: string }> {
    const show = async (rev: string): Promise<string> => {
      try {
        return await this.git(rootPath, ['show', `${rev}:${path}`])
      } catch {
        return '' // not in that revision — an addition
      }
    }
    const worktree = async (): Promise<string> => {
      try {
        return await readFile(join(rootPath, path), 'utf8')
      } catch {
        return '' // deleted from the working tree
      }
    }
    // A commit is read against its own parent, which is what "what this commit
    // did" means. A root commit has no parent, so the old side is empty.
    if (commit) return { old: await show(`${commit}^`), new: await show(commit) }
    return staged
      ? { old: await show('HEAD'), new: await show('') }
      : { old: await show(''), new: await worktree() }
  }

  async fileDiff(
    rootPath: string,
    path: string,
    staged: boolean,
    commit?: string
  ): Promise<FileDiff> {
    const common = ['diff', '--no-color', '--no-ext-diff']
    if (commit) {
      try {
        return parseUnifiedDiff(
          await this.git(rootPath, ['show', '--no-color', '--format=', commit, '--', path])
        )
      } catch {
        return EMPTY_DIFF
      }
    }
    try {
      const stdout = await this.git(rootPath, [
        ...common,
        ...(staged ? ['--cached'] : []),
        '--',
        path
      ])
      if (stdout.trim()) return parseUnifiedDiff(stdout)
    } catch {
      return EMPTY_DIFF
    }

    // Empty output means either "tracked and unchanged" or "untracked", and
    // those need opposite answers: nothing at all, versus the whole file as an
    // addition. Asking git which it is costs one call and is the difference
    // between an empty diff and a spurious full-file one.
    if (staged) return EMPTY_DIFF
    try {
      const tracked = await this.git(rootPath, ['ls-files', '--', path])
      if (tracked.trim()) return EMPTY_DIFF
    } catch {
      return EMPTY_DIFF
    }
    try {
      await this.git(rootPath, [...common, '--no-index', '--', '/dev/null', path])
      return EMPTY_DIFF // identical to nothing: an empty file
    } catch (err) {
      const stdout = (err as { stdout?: string }).stdout
      return stdout ? parseUnifiedDiff(stdout) : EMPTY_DIFF
    }
  }

  /**
   * Recent commits across every branch, for the graph.
   *
   * Capped rather than unbounded: the graph is a view of where you are, and a
   * vault with years of history would otherwise pay to lay out thousands of
   * rows nobody scrolls to. Fields are separated by U+001F and commits by NUL,
   * so a subject containing any ordinary punctuation survives intact.
   */
  async log(rootPath: string, limit: number): Promise<Commit[]> {
    // `%b` last, because a body is multi-line and every other field is not.
    const format = ['%H', '%P', '%an', '%ar', '%D', '%s', '%b'].join('%x1f')
    try {
      const stdout = await this.git(rootPath, [
        'log',
        '--all',
        '-z',
        `--max-count=${limit}`,
        `--pretty=format:${format}`
      ])
      return parseGitLog(stdout)
    } catch {
      return []
    }
  }

  /**
   * What one commit did: the body of its message, and the files it touched.
   *
   * `-z` because a path may contain anything at all, newlines included, and the
   * newline-delimited form escapes those in a way that has to be undone again.
   */
  async commitDetail(rootPath: string, hash: string): Promise<CommitDetail> {
    try {
      const detail = parseCommitDetail(
        await this.git(rootPath, ['show', '--name-status', '-z', '--format=%b', hash])
      )
      // A second command, because `--name-status` and `--numstat` answer
      // different questions and asking for both at once returns two sections
      // that have to be told apart. Its failure costs the counts, not the list.
      let counts: DiffStatsByPath = {}
      try {
        counts = parseNumstat(
          await this.git(rootPath, ['show', '--numstat', '-z', '--format=', hash])
        )
      } catch {
        counts = {}
      }
      return {
        ...detail,
        files: detail.files.map((file) => {
          const stat = counts[file.path]
          return stat ? { ...file, stat } : file
        })
      }
    } catch {
      return EMPTY_COMMIT_DETAIL
    }
  }

  /**
   * Move the working tree to a commit or branch.
   *
   * Git refuses when the move would overwrite uncommitted work, and that
   * refusal is what protects the user here, so the error is allowed through to
   * be shown rather than swallowed like a status read.
   */
  async checkout(rootPath: string, ref: string): Promise<void> {
    await this.git(rootPath, ['checkout', ref])
  }

  /** A new branch at a commit, and switch to it. */
  async createBranch(rootPath: string, name: string, at: string): Promise<void> {
    await this.git(rootPath, ['checkout', '-b', name, at])
  }

  /**
   * Undo a commit by making another that reverses it.
   *
   * `--no-edit` because an editor cannot open from here; the default message
   * names the commit being reverted, which is what anyone would have written.
   */
  async revert(rootPath: string, hash: string): Promise<void> {
    await this.git(rootPath, ['revert', '--no-edit', hash])
  }

  /** Apply one commit's changes on top of the current branch. */
  async cherryPick(rootPath: string, hash: string): Promise<void> {
    await this.git(rootPath, ['cherry-pick', hash])
  }

  /**
   * The git directories that hold this work tree's state, absolute.
   *
   * Asked of git rather than assumed to be `<vault>/.git`. A vault is often a
   * folder inside a larger repository, whose `.git` is further up, and a linked
   * worktree keeps its `HEAD` and `index` in one directory and its branches in
   * the shared one. Empty when there is no repository.
   */
  async gitDirectories(rootPath: string): Promise<string[]> {
    try {
      const out = await this.git(rootPath, ['rev-parse', '--absolute-git-dir', '--git-common-dir'])
      // The common directory can come back relative to where git was run.
      const dirs = out
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => resolve(rootPath, line))
      return [...new Set(dirs)]
    } catch {
      return []
    }
  }

  /** Whether this directory is inside a git work tree at all. */
  async isRepository(rootPath: string): Promise<boolean> {
    try {
      const out = await this.git(rootPath, ['rev-parse', '--is-inside-work-tree'])
      return out.trim() === 'true'
    } catch {
      return false
    }
  }

  /** Stage paths. `--` separates them from options, so a file named `-f` is safe. */
  async stage(rootPath: string, paths: string[]): Promise<void> {
    if (paths.length === 0) return
    await this.git(rootPath, ['add', '--', ...paths])
  }

  /** Unstage paths, leaving the working tree untouched. */
  async unstage(rootPath: string, paths: string[]): Promise<void> {
    if (paths.length === 0) return
    await this.git(rootPath, ['restore', '--staged', '--', ...paths])
  }

  /**
   * Throw away working-tree changes.
   *
   * Destructive and unrecoverable — git keeps no copy of what was discarded —
   * so the renderer confirms before calling this. An untracked file is deleted
   * rather than restored, since there is no version to restore it to.
   */
  async discard(rootPath: string, paths: string[], untracked: string[]): Promise<void> {
    if (paths.length > 0) await this.git(rootPath, ['restore', '--', ...paths])
    if (untracked.length > 0) await this.git(rootPath, ['clean', '-f', '--', ...untracked])
  }

  /**
   * Commit what is staged. Returns the message git printed, or null when it
   * refused — nothing staged, no identity configured, a hook rejecting it.
   */
  async commit(rootPath: string, message: string): Promise<string | null> {
    try {
      // The message goes through argv, so it is never interpreted by a shell.
      return (await this.git(rootPath, ['commit', '-m', message])).trim()
    } catch {
      return null
    }
  }

  async fileChanges(filePath: string): Promise<LineChange[]> {
    try {
      const stdout = await this.git(dirname(filePath), [
        // `diff-files`, not `diff`, and through `git()` for its flags. This runs
        // every time a code file is opened or saved, and the porcelain writes
        // the index whenever a file has been touched without changing. Measured
        // on 2.53 with two files touched and left as they were: `git diff -U0
        // -- file` rewrote .git/index with `--no-optional-locks` and without
        // it, and the watch on the index then had source control read
        // everything again. The plumbing gives the same hunks and writes
        // nothing.
        'diff-files',
        '-p',
        '--no-ext-diff',
        // No context lines: the hunk headers alone carry what a gutter needs.
        '-U0',
        '--',
        filePath
      ])
      return parseDiffHunks(stdout)
    } catch {
      return []
    }
  }

  /** Who last changed each line of the file as it is on disk. */
  async blame(filePath: string): Promise<BlameLine[]> {
    try {
      return parseBlame(
        await this.git(
          dirname(filePath),
          ['blame', '--porcelain', '--', filePath],
          // A few hundred bytes for every commit, on top of the whole file.
          { timeout: 15_000, maxBuffer: 32 * 1024 * 1024 }
        )
      )
    } catch {
      return []
    }
  }

  async fileHistory(filePath: string, limit: number): Promise<FileCommit[]> {
    try {
      return parseFileHistory(
        await this.git(dirname(filePath), [
          // Or a path with an accent in it comes back in quotes and octal.
          '-c',
          'core.quotepath=off',
          'log',
          '--follow',
          '--name-only',
          `--max-count=${limit}`,
          `--pretty=format:${FILE_HISTORY_FORMAT}`,
          '--',
          filePath
        ])
      )
    } catch {
      return []
    }
  }
}
