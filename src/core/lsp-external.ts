/**
 * Language servers Orrery can use and does not ship.
 *
 * Each belongs to a toolchain: a compiler, a runtime, or a program of a hundred
 * megabytes. It is used when it is on the machine, and its install command is
 * shown when it is not. Commands and arguments follow nvim-lspconfig, which has
 * more people checking them than this project does.
 *
 * `files` are extensions and whole file names. The protocol's name for the
 * language follows a colon where it is not the id.
 */
export interface ExternalServer {
  id: string
  label: string
  files: string
  /** Command and arguments, separated by spaces. */
  run: string
  /** A command, or `see` and an address where there is no single one. */
  install: string
  roots?: string
  options?: Record<string, unknown>
  settings?: Record<string, unknown>
}

const NPM = 'npm i -g '
const noDownloads = { xml: { downloadExternalResources: { enabled: false } } }

export const EXTERNAL_SERVERS: ExternalServer[] = [
  {
    id: 'ada',
    label: 'Ada',
    files: '.adb .ads',
    run: 'ada_language_server',
    install: 'see github.com/AdaCore/ada_language_server'
  },
  {
    id: 'asm',
    label: 'Assembly',
    files: '.asm .s .S',
    run: 'asm-lsp',
    install: 'cargo install asm-lsp',
    roots: '.asm-lsp.toml'
  },
  {
    id: 'astro',
    label: 'Astro',
    files: '.astro',
    run: 'astro-ls --stdio',
    install: `${NPM}@astrojs/language-server`,
    roots: 'package.json'
  },
  {
    id: 'awk',
    label: 'AWK',
    files: '.awk',
    run: 'awk-language-server',
    install: `${NPM}awk-language-server`
  },
  {
    id: 'bazel',
    label: 'Bazel and Starlark',
    files: '.bzl:bzl .star:bzl BUILD:bzl BUILD.bazel:bzl WORKSPACE:bzl MODULE.bazel:bzl',
    run: 'starpls',
    install: 'see github.com/withered-magic/starpls',
    roots: 'MODULE.bazel WORKSPACE WORKSPACE.bazel'
  },
  {
    id: 'clojure',
    label: 'Clojure',
    files: '.clj .cljs .cljc .edn',
    run: 'clojure-lsp',
    install: 'brew install clojure-lsp/brew/clojure-lsp-native',
    roots: 'deps.edn project.clj shadow-cljs.edn bb.edn'
  },
  {
    id: 'cmake',
    label: 'CMake',
    files: '.cmake CMakeLists.txt',
    run: 'neocmakelsp stdio',
    install: 'cargo install neocmakelsp',
    roots: 'CMakePresets.json'
  },
  {
    id: 'crystal',
    label: 'Crystal',
    files: '.cr',
    run: 'crystalline',
    install: 'see github.com/elbywan/crystalline',
    roots: 'shard.yml'
  },
  {
    id: 'csharp',
    label: 'C#',
    files: '.cs',
    run: 'csharp-ls',
    install: 'dotnet tool install -g csharp-ls',
    roots: 'global.json Directory.Build.props'
  },
  {
    id: 'cue',
    label: 'CUE',
    files: '.cue',
    run: 'cue lsp',
    install: 'go install cuelang.org/go/cmd/cue@latest',
    roots: 'cue.mod'
  },
  {
    id: 'd',
    label: 'D',
    files: '.d',
    run: 'serve-d',
    install: 'dub fetch serve-d && dub build serve-d',
    roots: 'dub.json dub.sdl'
  },
  {
    id: 'dart',
    label: 'Dart',
    files: '.dart',
    run: 'dart language-server --protocol=lsp',
    install: 'see dart.dev/get-dart',
    roots: 'pubspec.yaml'
  },
  {
    id: 'elixir',
    label: 'Elixir',
    files: '.ex .exs .heex:phoenix-heex',
    run: 'elixir-ls',
    install: 'brew install elixir-ls',
    roots: 'mix.exs'
  },
  {
    id: 'elm',
    label: 'Elm',
    files: '.elm',
    run: 'elm-language-server',
    install: `${NPM}@elm-tooling/elm-language-server`,
    roots: 'elm.json'
  },
  {
    id: 'erlang',
    label: 'Erlang',
    files: '.erl .hrl',
    run: 'elp server',
    install: 'see github.com/WhatsApp/erlang-language-platform',
    roots: 'rebar.config erlang.mk'
  },
  {
    id: 'fennel',
    label: 'Fennel',
    files: '.fnl',
    run: 'fennel-ls',
    install: 'see git.sr.ht/~xerool/fennel-ls',
    roots: 'flsproject.fnl'
  },
  {
    id: 'fish',
    label: 'Fish',
    files: '.fish',
    run: 'fish-lsp start',
    install: `${NPM}fish-lsp`
  },
  {
    id: 'fortran',
    label: 'Fortran',
    files: '.f .f90 .f95 .f03 .f08 .for',
    run: 'fortls',
    install: 'pipx install fortls',
    roots: '.fortls .fortlsrc'
  },
  {
    id: 'fsharp',
    label: 'F#',
    files: '.fs .fsi .fsx',
    run: 'fsautocomplete --adaptive-lsp-server-enabled',
    install: 'dotnet tool install -g fsautocomplete',
    options: { AutomaticWorkspaceInit: true }
  },
  {
    id: 'gleam',
    label: 'Gleam',
    files: '.gleam',
    run: 'gleam lsp',
    install: 'see gleam.run',
    roots: 'gleam.toml'
  },
  {
    id: 'glsl',
    label: 'GLSL',
    files: '.glsl .vert .frag .geom .comp .tesc .tese',
    run: 'glsl_analyzer',
    install: 'see github.com/nolanderc/glsl_analyzer'
  },
  {
    // Silent until the project has a graphql config file, by its own choice.
    id: 'graphql',
    label: 'GraphQL',
    files: '.graphql .gql',
    run: 'graphql-lsp server -m stream',
    install: `${NPM}graphql-language-service-cli graphql`,
    roots: '.graphqlrc .graphqlrc.yml .graphqlrc.json graphql.config.js'
  },
  {
    id: 'groovy',
    label: 'Groovy',
    files: '.groovy .gradle Jenkinsfile',
    run: 'groovy-language-server',
    install: 'see github.com/GroovyLanguageServer/groovy-language-server',
    roots: 'build.gradle settings.gradle'
  },
  {
    id: 'haskell',
    label: 'Haskell',
    files: '.hs .lhs:literate-haskell',
    run: 'haskell-language-server-wrapper --lsp',
    install: 'ghcup install hls',
    roots: 'stack.yaml cabal.project package.yaml'
  },
  {
    id: 'haxe',
    label: 'Haxe',
    files: '.hx',
    run: 'haxe-language-server',
    install: 'see github.com/vshaxe/haxe-language-server'
  },
  {
    id: 'janet',
    label: 'Janet',
    files: '.janet',
    run: 'janet-lsp --stdio',
    install: 'jpm install https://github.com/CFiggers/janet-lsp',
    roots: 'project.janet'
  },
  {
    id: 'java',
    label: 'Java',
    files: '.java',
    run: 'jdtls',
    install: 'brew install jdtls',
    roots: 'pom.xml build.gradle build.gradle.kts settings.gradle'
  },
  {
    id: 'jsonnet',
    label: 'Jsonnet',
    files: '.jsonnet .libsonnet',
    run: 'jsonnet-language-server',
    install: 'go install github.com/grafana/jsonnet-language-server@latest',
    roots: 'jsonnetfile.json'
  },
  {
    id: 'just',
    label: 'Just',
    files: '.just justfile Justfile',
    run: 'just-lsp',
    install: 'cargo install just-lsp'
  },
  {
    id: 'kotlin',
    label: 'Kotlin',
    files: '.kt .kts',
    run: 'kotlin-language-server',
    install: 'brew install kotlin-language-server',
    roots: 'settings.gradle settings.gradle.kts build.gradle.kts build.gradle pom.xml'
  },
  {
    id: 'latex',
    label: 'LaTeX',
    files: '.tex .bib:bibtex .sty .cls',
    run: 'texlab',
    install: 'cargo install --git https://github.com/latex-lsp/texlab',
    roots: '.latexmkrc latexmkrc Tectonic.toml'
  },
  {
    id: 'lua',
    label: 'Lua',
    files: '.lua',
    run: 'lua-language-server',
    install: 'brew install lua-language-server',
    roots: '.luarc.json .luarc.jsonc stylua.toml',
    // Or it asks to send usage data home.
    settings: { Lua: { telemetry: { enable: false } } }
  },
  {
    id: 'make',
    label: 'Make',
    files: '.mk:makefile Makefile:makefile makefile:makefile GNUmakefile:makefile',
    run: 'autotools-language-server',
    install: 'pipx install autotools-language-server'
  },
  {
    id: 'meson',
    label: 'Meson',
    files: 'meson.build meson.options',
    run: 'mesonlsp --lsp',
    install: 'see github.com/JCWasmx86/mesonlsp'
  },
  {
    id: 'mojo',
    label: 'Mojo',
    files: '.mojo',
    run: 'mojo-lsp-server',
    install: 'see docs.modular.com/mojo',
    roots: 'pixi.toml'
  },
  {
    id: 'nim',
    label: 'Nim',
    files: '.nim .nims',
    run: 'nimlangserver',
    install: 'nimble install nimlangserver'
  },
  {
    id: 'nix',
    label: 'Nix',
    files: '.nix',
    run: 'nil',
    install: 'nix profile install nixpkgs#nil',
    roots: 'flake.nix'
  },
  {
    id: 'nushell',
    label: 'Nushell',
    files: '.nu:nu',
    run: 'nu --lsp',
    install: 'cargo install nu'
  },
  {
    id: 'ocaml',
    label: 'OCaml',
    files: '.ml .mli:ocaml.interface',
    run: 'ocamllsp',
    install: 'opam install ocaml-lsp-server',
    roots: 'dune-project dune-workspace'
  },
  {
    id: 'odin',
    label: 'Odin',
    files: '.odin',
    run: 'ols',
    install: 'see github.com/DanielGavin/ols',
    roots: 'ols.json'
  },
  {
    id: 'perl',
    label: 'Perl',
    files: '.pl .pm .t',
    run: 'pls',
    install: 'cpanm PLS'
  },
  {
    id: 'php',
    label: 'PHP',
    files: '.php .phtml',
    run: 'intelephense --stdio',
    install: `${NPM}intelephense`,
    roots: 'composer.json'
  },
  {
    id: 'prisma',
    label: 'Prisma',
    files: '.prisma',
    run: 'prisma-language-server --stdio',
    install: `${NPM}@prisma/language-server`,
    roots: 'package.json',
    // It reads a setting without checking that it was given any.
    settings: { prisma: {} }
  },
  {
    id: 'protobuf',
    label: 'Protocol Buffers',
    files: '.proto:proto',
    run: 'buf lsp serve --log-format=text',
    install: 'go install github.com/bufbuild/buf/cmd/buf@latest',
    roots: 'buf.yaml'
  },
  {
    id: 'purescript',
    label: 'PureScript',
    files: '.purs',
    run: 'purescript-language-server --stdio',
    install: `${NPM}purescript-language-server`,
    roots: 'spago.yaml spago.dhall'
  },
  {
    id: 'qml',
    label: 'QML',
    files: '.qml',
    run: 'qmlls',
    install: 'see doc.qt.io/qt-6/qtqml-tooling-qmlls.html'
  },
  {
    id: 'r',
    label: 'R',
    files: '.r .R',
    run: 'R --no-echo -e languageserver::run()',
    install: `R -e 'install.packages("languageserver")'`
  },
  {
    id: 'racket',
    label: 'Racket',
    files: '.rkt',
    run: 'racket --lib racket-langserver',
    install: 'raco pkg install racket-langserver'
  },
  {
    id: 'rego',
    label: 'Rego',
    files: '.rego',
    run: 'regols',
    install: 'go install github.com/kitagry/regols@latest'
  },
  {
    id: 'rescript',
    label: 'ReScript',
    files: '.res .resi',
    run: 'rescript-language-server --stdio',
    install: `${NPM}@rescript/language-server`,
    roots: 'rescript.json bsconfig.json'
  },
  {
    id: 'ruby',
    label: 'Ruby',
    files: '.rb .rake .gemspec Gemfile Rakefile',
    run: 'ruby-lsp',
    install: 'gem install ruby-lsp',
    roots: 'Gemfile'
  },
  {
    id: 'scala',
    label: 'Scala',
    files: '.scala .sc .sbt',
    run: 'metals',
    install: 'cs install metals',
    roots: 'build.sbt build.sc build.mill'
  },
  {
    id: 'slint',
    label: 'Slint',
    files: '.slint',
    run: 'slint-lsp',
    install: 'cargo install slint-lsp'
  },
  {
    id: 'solidity',
    label: 'Solidity',
    files: '.sol',
    run: 'nomicfoundation-solidity-language-server --stdio',
    install: `${NPM}@nomicfoundation/solidity-language-server`,
    roots: 'foundry.toml hardhat.config.js hardhat.config.ts remappings.txt'
  },
  {
    id: 'sql',
    label: 'SQL',
    files: '.sql',
    run: 'sqls',
    install: 'go install github.com/sqls-server/sqls@latest'
  },
  {
    id: 'svelte',
    label: 'Svelte',
    files: '.svelte',
    run: 'svelteserver --stdio',
    install: `${NPM}svelte-language-server`,
    roots: 'svelte.config.js package.json',
    // Or it runs svelte.config.js, out of whatever folder was opened.
    options: { isTrusted: false }
  },
  {
    id: 'swift',
    label: 'Swift',
    files: '.swift',
    run: 'sourcekit-lsp',
    install: 'see swift.org/install',
    roots: 'Package.swift'
  },
  {
    id: 'terraform',
    label: 'Terraform',
    files: '.tf .tfvars:terraform-vars',
    run: 'terraform-ls serve',
    install: 'go install github.com/hashicorp/terraform-ls@latest',
    roots: '.terraform'
  },
  {
    id: 'thrift',
    label: 'Thrift',
    files: '.thrift',
    run: 'thriftls',
    install: 'go install github.com/joyme123/thrift-ls@latest'
  },
  {
    id: 'toml',
    label: 'TOML',
    files: '.toml',
    run: 'taplo lsp stdio',
    install: 'cargo install taplo-cli --features lsp',
    roots: '.taplo.toml taplo.toml'
  },
  {
    id: 'typst',
    label: 'Typst',
    files: '.typ',
    run: 'tinymist',
    install: 'cargo install --git https://github.com/Myriad-Dreamin/tinymist tinymist-cli',
    roots: 'typst.toml'
  },
  {
    id: 'vala',
    label: 'Vala',
    files: '.vala .vapi',
    run: 'vala-language-server',
    install: 'see github.com/vala-lang/vala-language-server'
  },
  {
    id: 'verilog',
    label: 'Verilog',
    files: '.v .sv:systemverilog .svh:systemverilog',
    run: 'verible-verilog-ls',
    install: 'see github.com/chipsalliance/verible',
    roots: 'verible.filelist'
  },
  {
    id: 'vhdl',
    label: 'VHDL',
    files: '.vhd .vhdl',
    run: 'vhdl_ls',
    install: 'cargo install vhdl_ls',
    roots: 'vhdl_ls.toml'
  },
  {
    id: 'vue',
    label: 'Vue',
    files: '.vue',
    run: 'vue-language-server --stdio',
    // Version 3 hands half its questions to an editor plugin for TypeScript.
    install: `${NPM}@vue/language-server@2`,
    roots: 'package.json',
    options: { vue: { hybridMode: false } }
  },
  {
    id: 'wgsl',
    label: 'WGSL',
    files: '.wgsl',
    run: 'wgsl-analyzer',
    install: 'cargo install --git https://github.com/wgsl-analyzer/wgsl-analyzer wgsl-analyzer'
  },
  {
    id: 'xml',
    label: 'XML',
    files: '.xml .xsd .xsl .xslt .svg',
    run: 'lemminx',
    install: 'see github.com/redhat-developer/vscode-xml/releases',
    // It would fetch the schema a file names, wherever that is.
    options: { settings: noDownloads },
    settings: noDownloads
  },
  {
    id: 'zig',
    label: 'Zig',
    files: '.zig .zon',
    run: 'zls',
    install: 'see zigtools.org/zls/install',
    roots: 'build.zig zls.json'
  }
]
