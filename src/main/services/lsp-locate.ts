import { execFile } from 'node:child_process'
import { constants, existsSync } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, sep } from 'node:path'
import { promisify } from 'node:util'
import type { ServerSource, ServerSpec } from '@core/lsp-servers'

const run = promisify(execFile)

export interface Launch {
  source: Exclude<ServerSource, 'missing'>
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
}

/**
 * Where toolchains put their programs.
 *
 * They are added to PATH by a shell profile, and an app started from the
 * desktop never read one: Rust worked from a terminal and not from the icon.
 */
const TOOL_FOLDERS = [join('.cargo', 'bin'), join('go', 'bin'), join('.local', 'bin')]

async function onPath(command: string): Promise<string | null> {
  const name = process.platform === 'win32' ? `${command}.exe` : command
  const folders = [
    // Only whole paths. A `.` in PATH would mean the folder being looked at.
    ...(process.env['PATH'] ?? '').split(delimiter).filter((folder) => isAbsolute(folder)),
    ...TOOL_FOLDERS.map((folder) => join(homedir(), folder))
  ]
  for (const folder of folders) {
    const file = join(folder, name)
    const runs = await access(file, constants.X_OK).then(
      () => true,
      () => false
    )
    if (runs) return file
  }
  return null
}

async function answers(command: string, probe: string[] | undefined): Promise<boolean> {
  if (!probe) return true
  return run(command, probe, { timeout: 5000 }).then(
    () => true,
    () => false
  )
}

/** A file inside one of the app's own packages. */
export function packagedFile(path: string): string | null {
  const [name, ...rest] = path.split('/')
  try {
    const file = join(dirname(require.resolve(`${name}/package.json`)), ...rest)
    // Some are kept out of the archive, and are still resolved as if inside it.
    const loose = file.replace(`app.asar${sep}`, `app.asar.unpacked${sep}`)
    return existsSync(loose) ? loose : file
  } catch {
    return null
  }
}

/** How to start a server, or null when it is nowhere to be found. */
export async function locateServer(spec: ServerSpec): Promise<Launch | null> {
  const installed = await onPath(spec.command)
  if (installed && (await answers(installed, spec.probe))) {
    return { source: 'installed', command: installed, args: spec.args, env: process.env }
  }
  const script = spec.script ? packagedFile(spec.script) : null
  if (!script) return null
  // Electron's own binary, asked to be Node: there may be no other on the machine.
  return {
    source: 'included',
    command: process.execPath,
    args: [script, ...spec.args],
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  }
}

/**
 * Options that depend on where the app is.
 *
 * Left to itself the TypeScript server runs the `typescript` it finds in the
 * project's own node_modules. That is a program out of a folder that may have
 * been cloned a minute ago, started by looking at a file, so it is told to use
 * ours.
 */
export function optionsFor(spec: ServerSpec): Record<string, unknown> {
  if (spec.id !== 'typescript') return spec.options ?? {}
  const path = packagedFile('typescript/lib/tsserver.js')
  return { ...spec.options, ...(path ? { tsserver: { path } } : {}) }
}
