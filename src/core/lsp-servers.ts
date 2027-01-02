import { EXTERNAL_SERVERS } from './lsp-external'
import { basename, extname } from './paths'

/**
 * The language servers Orrery knows how to talk to.
 *
 * The ones that are npm packages ship with the app. They used to be looked for
 * on PATH like the rest, to keep the download small, and the result was that
 * opening a TypeScript file did nothing until you had read a toast and run a
 * command. The ones that belong to a compiler are still looked for: nobody
 * writes those languages without the toolchain they come from. Rust, Go and C
 * are here because setup installs them, and the rest are in `lsp-external.ts`.
 *
 * One you have installed yourself comes first, so a newer version wins.
 */
export interface ServerSpec {
  /** Names the server here and in `lsp:installed`. */
  id: string
  /** Human name, for the UI. */
  label: string
  /** Executable to look for on PATH. */
  command: string
  args: string[]
  /**
   * Arguments that make it do nothing and succeed, where being on PATH is not
   * enough: rustup leaves a `rust-analyzer` that only says it is not installed.
   */
  probe?: string[]
  /** Its entry point under node_modules, when it ships with the app. */
  script?: string
  /** What the user would run to get it, or `see` and an address. */
  install: string
  /** Files that mark the top of a project in this language. */
  rootMarkers: string[]
  /** Sent with `initialize`. */
  options?: Record<string, unknown>
  /** What to answer when it asks for its settings, by section. */
  settings?: Record<string, unknown>
}

/** On this machine, part of the app, or nowhere. */
export type ServerSource = 'installed' | 'included' | 'missing'

const SERVERS: ServerSpec[] = [
  {
    id: 'typescript',
    label: 'TypeScript',
    command: 'typescript-language-server',
    args: ['--stdio'],
    script: 'typescript-language-server/lib/cli.mjs',
    install: 'npm i -g typescript-language-server typescript',
    rootMarkers: ['tsconfig.json', 'jsconfig.json', 'package.json'],
    // Or it runs npm in the background to fetch types for what a file imports.
    options: { disableAutomaticTypingAcquisition: true }
  },
  {
    id: 'python',
    label: 'Python',
    command: 'pyright-langserver',
    args: ['--stdio'],
    script: 'pyright/langserver.index.js',
    install: 'npm i -g pyright',
    rootMarkers: ['pyproject.toml', 'setup.py', 'requirements.txt']
  },
  {
    id: 'json',
    label: 'JSON',
    command: 'vscode-json-language-server',
    args: ['--stdio'],
    script: 'vscode-langservers-extracted/bin/vscode-json-language-server',
    install: 'npm i -g vscode-langservers-extracted',
    rootMarkers: [],
    // A file names its schema by address, and a file may have come from
    // anywhere. Anything not on disk is asked of us instead, and refused.
    options: { handledSchemaProtocols: ['file'], provideFormatter: false },
    // Checks nothing until it is told to.
    settings: { json: { validate: { enable: true } } }
  },
  {
    id: 'css',
    label: 'CSS',
    command: 'vscode-css-language-server',
    args: ['--stdio'],
    script: 'vscode-langservers-extracted/bin/vscode-css-language-server',
    install: 'npm i -g vscode-langservers-extracted',
    rootMarkers: ['package.json'],
    // Checks nothing until it is told to, in each of its three languages.
    settings: { css: { validate: true }, scss: { validate: true }, less: { validate: true } }
  },
  {
    id: 'html',
    label: 'HTML',
    command: 'vscode-html-language-server',
    args: ['--stdio'],
    script: 'vscode-langservers-extracted/bin/vscode-html-language-server',
    install: 'npm i -g vscode-langservers-extracted',
    rootMarkers: ['package.json'],
    options: { embeddedLanguages: { css: true, javascript: true } }
  },
  {
    id: 'yaml',
    label: 'YAML',
    command: 'yaml-language-server',
    args: ['--stdio'],
    script: 'yaml-language-server/bin/yaml-language-server',
    install: 'npm i -g yaml-language-server',
    rootMarkers: [],
    // Its catalogue of schemas is a website it reads on starting.
    settings: { yaml: { schemaStore: { enable: false } } }
  },
  {
    id: 'shell',
    label: 'Shell',
    command: 'bash-language-server',
    args: ['start'],
    script: 'bash-language-server/out/cli.js',
    install: 'npm i -g bash-language-server',
    rootMarkers: []
  },
  {
    id: 'rust',
    label: 'Rust',
    command: 'rust-analyzer',
    args: [],
    install: 'rustup component add rust-analyzer',
    probe: ['--version'],
    rootMarkers: ['Cargo.toml']
  },
  {
    id: 'go',
    label: 'Go',
    command: 'gopls',
    args: [],
    install: 'go install golang.org/x/tools/gopls@latest',
    rootMarkers: ['go.mod']
  },
  {
    id: 'c',
    label: 'C and C++',
    command: 'clangd',
    args: [],
    install: 'sudo apt install clangd',
    rootMarkers: ['compile_commands.json', 'CMakeLists.txt', 'Makefile']
  },
  {
    id: 'docker',
    label: 'Dockerfile',
    command: 'docker-langserver',
    args: ['--stdio'],
    script: 'dockerfile-language-server-nodejs/bin/docker-langserver',
    install: 'npm i -g dockerfile-language-server-nodejs',
    rootMarkers: []
  },
  {
    id: 'vim',
    label: 'Vim script',
    command: 'vim-language-server',
    args: ['--stdio'],
    script: 'vim-language-server/bin/index.js',
    install: 'npm i -g vim-language-server',
    rootMarkers: []
  },
  ...EXTERNAL_SERVERS.map((server): ServerSpec => {
    const [command, ...args] = server.run.split(' ')
    return {
      id: server.id,
      label: server.label,
      command: command!,
      args,
      install: server.install,
      rootMarkers: server.roots?.split(' ') ?? [],
      ...(server.options && { options: server.options }),
      ...(server.settings && { settings: server.settings })
    }
  })
]

/**
 * Extension to server, and to the `languageId` the protocol has for it.
 *
 * The two differ, and it matters: a `.tsx` announced as `typescript` is parsed
 * without JSX, and every tag in it comes back as a syntax error.
 */
const BY_EXTENSION: Record<string, [server: string, languageId: string]> = {
  '.ts': ['typescript', 'typescript'],
  '.mts': ['typescript', 'typescript'],
  '.cts': ['typescript', 'typescript'],
  '.tsx': ['typescript', 'typescriptreact'],
  '.js': ['typescript', 'javascript'],
  '.mjs': ['typescript', 'javascript'],
  '.cjs': ['typescript', 'javascript'],
  '.jsx': ['typescript', 'javascriptreact'],
  '.py': ['python', 'python'],
  '.pyi': ['python', 'python'],
  '.json': ['json', 'json'],
  '.jsonc': ['json', 'jsonc'],
  '.css': ['css', 'css'],
  '.scss': ['css', 'scss'],
  '.less': ['css', 'less'],
  '.html': ['html', 'html'],
  '.htm': ['html', 'html'],
  '.yaml': ['yaml', 'yaml'],
  '.yml': ['yaml', 'yaml'],
  '.sh': ['shell', 'shellscript'],
  '.bash': ['shell', 'shellscript'],
  '.rs': ['rust', 'rust'],
  '.go': ['go', 'go'],
  '.c': ['c', 'c'],
  '.h': ['c', 'c'],
  '.cc': ['c', 'cpp'],
  '.cpp': ['c', 'cpp'],
  '.cxx': ['c', 'cpp'],
  '.hpp': ['c', 'cpp'],
  '.hh': ['c', 'cpp'],
  '.hxx': ['c', 'cpp'],
  '.ino': ['c', 'cpp'],
  '.m': ['c', 'objective-c'],
  '.mm': ['c', 'objective-cpp'],
  '.cu': ['c', 'cuda-cpp'],
  '.dockerfile': ['docker', 'dockerfile'],
  '.vim': ['vim', 'vim']
}

/** Files known by their whole name. */
const BY_NAME: Record<string, [server: string, languageId: string]> = {
  'go.mod': ['go', 'go.mod'],
  'go.work': ['go', 'go.work'],
  Dockerfile: ['docker', 'dockerfile'],
  Containerfile: ['docker', 'dockerfile'],
  '.vimrc': ['vim', 'vim'],
  '.bashrc': ['shell', 'shellscript'],
  '.profile': ['shell', 'shellscript']
}

for (const { id, files } of EXTERNAL_SERVERS) {
  for (const entry of files.split(' ')) {
    const [name, languageId = id] = entry.split(':') as [string, string?]
    const table = name.startsWith('.') ? BY_EXTENSION : BY_NAME
    table[name.startsWith('.') ? name.toLowerCase() : name] ??= [id, languageId]
  }
}

function entryFor(filePath: string): [server: string, languageId: string] | undefined {
  const name = basename(filePath)
  // `Dockerfile.dev` is a Dockerfile, whatever its extension says.
  if (/^(Dockerfile|Containerfile)\./.test(name)) return BY_NAME['Dockerfile']
  return BY_NAME[name] ?? BY_EXTENSION[extname(name).toLowerCase()]
}

/** Files that take comments in spite of their extension. */
const JSON_WITH_COMMENTS = /^(tsconfig|jsconfig)(\..+)?\.json$/

/** How to get a server, as a sentence. */
export function howToGet({ install }: ServerSpec): string {
  return install.startsWith('see ')
    ? `Get it from ${install.slice('see '.length)}`
    : `To get it, run: ${install}`
}

export function allServers(): ServerSpec[] {
  return SERVERS
}

/** The server that would serve this file, installed or not. */
export function serverForFile(filePath: string): ServerSpec | null {
  const id = entryFor(filePath)?.[0]
  return SERVERS.find((s) => s.id === id) ?? null
}

/** The `languageId` to report in `textDocument/didOpen`. */
export function languageIdForFile(filePath: string): string | null {
  if (JSON_WITH_COMMENTS.test(basename(filePath))) return 'jsonc'
  return entryFor(filePath)?.[1] ?? null
}
