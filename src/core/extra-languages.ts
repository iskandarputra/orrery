/**
 * Languages the editor's own list of 143 leaves out.
 *
 * Two kinds. Some are close enough to one it has to be coloured as that one: a
 * shader is C++ to a highlighter. The rest are described by the few things that
 * make code readable, which are its comments, its strings and its words.
 */
export interface ExtraLanguage {
  name: string
  /** Without the dot, separated by spaces. */
  extensions: string
  /** Whole names, for files that have no extension to go by. */
  files?: string
  /** What a code fence may call it, besides its name. */
  alias?: string
  /** Coloured as this one, from the editor's own list. */
  like?: string
  rules?: LanguageRules
}

export interface LanguageRules {
  line?: string[]
  block?: [open: string, close: string]
  /** What opens a string, longest first. It closes with the same. */
  quotes?: string[]
  keywords: string
  /** Letter case does not matter in its words. */
  anyCase?: boolean
  /** Characters a word may hold besides letters, digits and `_`. */
  wordExtra?: string
}

const DOUBLE = ['"']
const EITHER = ['"', "'"]

export const EXTRA_LANGUAGES: ExtraLanguage[] = [
  {
    name: 'JSON with Comments',
    extensions: 'jsonc json5',
    alias: 'jsonc json5',
    like: 'JavaScript'
  },
  {
    name: 'Zsh',
    extensions: 'zsh',
    files: '.zshrc .zshenv .bashrc .profile',
    alias: 'zsh',
    like: 'Shell'
  },
  {
    name: 'Settings',
    extensions: 'env conf',
    files: '.env .editorconfig .npmrc',
    alias: 'dotenv conf',
    like: 'Properties files'
  },
  { name: 'Svelte', extensions: 'svelte', like: 'HTML' },
  { name: 'Astro', extensions: 'astro', like: 'HTML' },
  {
    name: 'HTML template',
    extensions: 'ejs erb mustache heex',
    alias: 'ejs erb heex',
    like: 'HTML'
  },
  { name: 'Twig', extensions: 'twig njk', alias: 'twig nunjucks', like: 'Jinja' },
  { name: 'GLSL', extensions: 'glsl vert frag geom comp tesc tese', like: 'C++' },
  { name: 'HLSL', extensions: 'hlsl fx', like: 'C++' },
  { name: 'Metal', extensions: 'metal', like: 'C++' },
  { name: 'CUDA', extensions: 'cu cuh', like: 'C++' },
  { name: 'Vala', extensions: 'vala vapi', like: 'C#' },
  { name: 'QML', extensions: 'qml', like: 'JavaScript' },
  { name: 'Mojo', extensions: 'mojo', like: 'Python' },
  {
    name: 'Starlark',
    extensions: 'star',
    files: 'WORKSPACE BUILD.bazel MODULE.bazel',
    alias: 'bazel',
    like: 'Python'
  },
  { name: 'Raku', extensions: 'raku rakumod', like: 'Perl' },
  { name: 'Racket', extensions: 'rkt', like: 'Scheme' },
  { name: 'Fennel', extensions: 'fnl', like: 'Clojure' },
  { name: 'Janet', extensions: 'janet', like: 'Clojure' },
  {
    name: 'Ada',
    extensions: 'adb ads',
    rules: {
      line: ['--'],
      quotes: DOUBLE,
      anyCase: true,
      keywords:
        'abort abs abstract accept access aliased all and array at begin body case constant declare delay delta digits do else elsif end entry exception exit for function generic goto if in interface is limited loop mod new not null of or others out overriding package pragma private procedure protected raise range record rem renames requeue return reverse select separate some subtype synchronized tagged task terminate then type until use when while with xor'
    }
  },
  {
    name: 'Assembly',
    extensions: 'asm nasm',
    alias: 'asm',
    rules: {
      line: [';', '#', '//'],
      block: ['/*', '*/'],
      quotes: EITHER,
      anyCase: true,
      wordExtra: '.%',
      keywords:
        'section segment global extern .text .data .bss .globl .global .section .align .byte .word .long .quad .ascii .asciz .string .type .size db dw dd dq resb resw resd resq equ times mov lea push pop call ret jmp je jne jz jnz jg jge jl jle ja jb cmp test add sub mul imul div idiv inc dec and or xor not neg shl shr sar rol ror nop int syscall leave enter ldr str ldp stp adr adrp bl blr br b cbz cbnz li la lw sw ld sd beq bne blt bge jal jalr ecall'
    }
  },
  {
    name: 'AWK',
    extensions: 'awk',
    rules: {
      line: ['#'],
      quotes: DOUBLE,
      keywords:
        'BEGIN END BEGINFILE ENDFILE function func if else while for do break continue next nextfile exit return delete in getline print printf switch case default'
    }
  },
  {
    name: 'Batch',
    extensions: 'bat cmd',
    alias: 'bat cmd',
    rules: {
      line: ['::', 'rem ', 'REM ', '@rem ', '@REM '],
      quotes: DOUBLE,
      anyCase: true,
      keywords:
        'call cd chdir cls copy defined del do echo else endlocal equ errorlevel exist exit for geq goto gtr if in leq lss md mkdir move neq not off on pause popd pushd rd ren rmdir set setlocal shift start title type xcopy'
    }
  },
  {
    name: 'Bicep',
    extensions: 'bicep bicepparam',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: ["'''", "'"],
      keywords:
        'param var resource module output targetScope existing for in if import using type func metadata provider extension with as true false null string int bool object array'
    }
  },
  {
    name: 'CUE',
    extensions: 'cue',
    rules: {
      line: ['//'],
      quotes: ['"""', "'''", '"', "'"],
      keywords:
        'package import for in if let true false null string bytes bool int float number uint len close and or div mod quo rem'
    }
  },
  {
    name: 'Elixir',
    extensions: 'ex exs',
    alias: 'ex',
    rules: {
      line: ['#'],
      quotes: ['"""', "'''", '"', "'"],
      wordExtra: '?!@',
      keywords:
        'after and catch cond def defcallback defdelegate defexception defguard defimpl defmacro defmacrop defmodule defoverridable defp defprotocol defstruct do else end false fn for if import in nil not or quote raise receive require rescue super true try unless unquote use alias when with @doc @moduledoc @spec @type @impl'
    }
  },
  {
    name: 'Fish',
    extensions: 'fish',
    rules: {
      line: ['#'],
      quotes: EITHER,
      wordExtra: '-',
      keywords:
        'and begin break builtin case command continue else end exec for function if in not or return set source status string switch test while argparse abbr alias bind complete echo emit eval read'
    }
  },
  {
    name: 'Gleam',
    extensions: 'gleam',
    rules: {
      line: ['//'],
      quotes: DOUBLE,
      keywords:
        'as assert auto case const delegate derive echo else external fn if implement import let macro opaque panic pub test todo type use True False Nil Ok Error'
    }
  },
  {
    name: 'GraphQL',
    extensions: 'graphql gql',
    alias: 'gql',
    rules: {
      line: ['#'],
      quotes: ['"""', '"'],
      wordExtra: '@$',
      keywords:
        'query mutation subscription fragment on type interface union enum input scalar directive schema extend implements repeatable true false null'
    }
  },
  {
    name: 'HCL',
    extensions: 'hcl tf tfvars nomad',
    alias: 'terraform tf',
    rules: {
      line: ['#', '//'],
      block: ['/*', '*/'],
      quotes: DOUBLE,
      wordExtra: '-',
      keywords:
        'resource data variable output locals module provider terraform backend required_providers required_version provisioner connection lifecycle dynamic moved import check removed for_each count depends_on for in if else endif endfor true false null string number bool list map set object tuple any var local each self path'
    }
  },
  {
    name: 'Jsonnet',
    extensions: 'jsonnet libsonnet',
    rules: {
      line: ['//', '#'],
      block: ['/*', '*/'],
      quotes: EITHER,
      wordExtra: '$',
      keywords:
        'assert else error false for function if import importstr importbin in local null tailstrict then self super true $ std'
    }
  },
  {
    name: 'Just',
    extensions: 'just',
    files: 'justfile Justfile .justfile',
    rules: {
      line: ['#'],
      quotes: ["'''", '"""', '"', "'", '`'],
      wordExtra: '-',
      keywords:
        'alias export import mod set if else assert true false shell dotenv-load positional-arguments'
    }
  },
  {
    name: 'Makefile',
    extensions: 'mk mak',
    files: 'Makefile makefile GNUmakefile',
    alias: 'make',
    rules: {
      line: ['#'],
      quotes: EITHER,
      wordExtra: '-.$@%<^',
      keywords:
        'define endef undefine ifdef ifndef ifeq ifneq else endif include -include sinclude override export unexport private vpath .PHONY .SUFFIXES .DEFAULT .PRECIOUS .SECONDARY .ONESHELL .DEFAULT_GOAL $@ $< $^ $% shell wildcard patsubst subst filter filter-out foreach call eval sort dir notdir addprefix addsuffix basename'
    }
  },
  {
    name: 'Meson',
    extensions: 'meson',
    files: 'meson.build meson.options meson_options.txt',
    rules: {
      line: ['#'],
      quotes: ["'''", "'"],
      keywords:
        'if elif else endif foreach endforeach break continue and or not in true false project executable library static_library shared_library dependency declare_dependency include_directories subdir files custom_target configure_file test install_data get_option import meson'
    }
  },
  {
    name: 'Nim',
    extensions: 'nim nims nimble',
    rules: {
      line: ['#'],
      block: ['#[', ']#'],
      quotes: ['"""', '"', "'"],
      keywords:
        'addr and as asm bind block break case cast concept const continue converter defer discard distinct div do elif else end enum except export finally for from func if import in include interface is isnot iterator let macro method mixin mod nil not notin object of or out proc ptr raise ref return shl shr static template try tuple type using var when while xor yield true false echo result'
    }
  },
  {
    name: 'Nix',
    extensions: 'nix',
    rules: {
      line: ['#'],
      block: ['/*', '*/'],
      quotes: ["''", '"'],
      wordExtra: "-'",
      keywords:
        'assert else if in inherit let or rec then with true false null import builtins throw abort derivation map toString'
    }
  },
  {
    name: 'Nushell',
    extensions: 'nu',
    alias: 'nu',
    rules: {
      line: ['#'],
      quotes: ['"', "'", '`'],
      wordExtra: '-$',
      keywords:
        'alias break catch const continue def do each else export extern for hide if in let loop match module mut not null or overlay return source try use where while with-env xor and true false $env $in $it $nu'
    }
  },
  {
    name: 'Odin',
    extensions: 'odin',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: ['"', "'", '`'],
      wordExtra: '#@',
      keywords:
        'asm auto_cast bit_field bit_set break case cast context continue defer distinct do dynamic else enum fallthrough for foreign if import in map matrix not_in or_break or_continue or_else or_return package proc return struct switch transmute typeid union using when where true false nil int uint f32 f64 string bool rune rawptr any'
    }
  },
  {
    name: 'Prisma',
    extensions: 'prisma',
    rules: {
      line: ['//'],
      quotes: DOUBLE,
      wordExtra: '@',
      keywords:
        'datasource generator model enum type view true false null String Boolean Int BigInt Float Decimal DateTime Json Bytes Unsupported @id @unique @default @relation @map @updatedAt @ignore @@id @@unique @@index @@map @@ignore @@schema'
    }
  },
  {
    name: 'PureScript',
    extensions: 'purs',
    rules: {
      line: ['--'],
      block: ['{-', '-}'],
      quotes: ['"""', '"'],
      wordExtra: "'",
      keywords:
        'ado as case class data derive do else false forall foreign hiding if import in infix infixl infixr instance let module newtype of then true type where'
    }
  },
  {
    name: 'Rego',
    extensions: 'rego',
    rules: {
      line: ['#'],
      quotes: ['"', '`'],
      keywords:
        'package import default not with as some every in if contains else true false null input data'
    }
  },
  {
    name: 'ReScript',
    extensions: 'res resi',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: ['"', '`'],
      wordExtra: "@'",
      keywords:
        'and as assert async await catch constraint downto else exception external false for if in include let module mutable of open private rec switch to true try type when while @module @val @send @react.component'
    }
  },
  {
    name: 'Slint',
    extensions: 'slint',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: DOUBLE,
      wordExtra: '-@',
      keywords:
        'animate callback component else enum export for from function global if import in in-out inherits out pure private property public return root self parent states struct transitions true false when'
    }
  },
  {
    name: 'Solidity',
    extensions: 'sol',
    alias: 'sol',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: EITHER,
      keywords:
        'abstract address anonymous as assembly bool break bytes bytes32 calldata catch constant constructor continue contract delete do else emit enum error event external fallback false final for from function if immutable import indexed int int256 interface internal is library mapping memory modifier new override payable pragma private public pure receive require return returns revert solidity storage string struct super this throw true try type uint uint8 uint256 unchecked using var view virtual while'
    }
  },
  {
    name: 'Thrift',
    extensions: 'thrift',
    rules: {
      line: ['//', '#'],
      block: ['/*', '*/'],
      quotes: EITHER,
      keywords:
        'namespace include cpp_include typedef const enum struct union exception service extends throws oneway void required optional bool byte i8 i16 i32 i64 double string binary list set map true false'
    }
  },
  {
    name: 'Typst',
    extensions: 'typ',
    alias: 'typ',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      quotes: DOUBLE,
      wordExtra: '#-',
      keywords:
        '#let #set #show #import #include #if #else #for #while #return #context let set show import include if else for while in return break continue and or not none auto true false as context'
    }
  },
  {
    name: 'Vim script',
    extensions: 'vim',
    files: '.vimrc .gvimrc',
    alias: 'vim viml',
    rules: {
      // `"` opens a comment here as well as a string. At the start of a line it
      // is always the comment, which is the case handled.
      line: ['"'],
      quotes: ["'"],
      keywords:
        'abort augroup autocmd break call catch command const continue def echo echom else elseif end enddef endfor endfunction endif endtry endwhile execute export filetype finally finish for function highlight if import in inoremap let local map nmap nnoremap noremap normal onoremap plugin return runtime set setlocal silent source syntax throw try unlet vim9script vnoremap while'
    }
  },
  {
    name: 'WGSL',
    extensions: 'wgsl',
    rules: {
      line: ['//'],
      block: ['/*', '*/'],
      wordExtra: '@',
      keywords:
        'alias break case const const_assert continue continuing default diagnostic discard else enable false fn for if let loop override requires return struct switch true var while bool f16 f32 i32 u32 vec2 vec3 vec4 mat2x2 mat3x3 mat4x4 array atomic ptr sampler texture_2d uniform storage workgroup private function read write read_write @vertex @fragment @compute @group @binding @location @builtin'
    }
  },
  {
    name: 'Zig',
    extensions: 'zig zon',
    rules: {
      line: ['//'],
      quotes: EITHER,
      wordExtra: '@',
      keywords:
        'addrspace align allowzero and anyframe anytype asm async await break callconv catch comptime const continue defer else enum errdefer error export extern false fn for if inline linksection noalias noinline nosuspend null opaque or orelse packed pub resume return struct suspend switch test threadlocal true try undefined union unreachable usingnamespace var volatile while void bool u8 u16 u32 u64 usize i8 i16 i32 i64 isize f32 f64 type'
    }
  },
  // Endings the editor's own entries for these leave out.
  { name: 'Gas', extensions: 'S', like: 'Gas' },
  { name: 'Erlang', extensions: 'hrl', like: 'Erlang' },
  { name: 'Fortran', extensions: 'f03 f08', like: 'Fortran' },
  { name: 'F#', extensions: 'fsi fsx', like: 'F#' },
  { name: 'Haskell', extensions: 'lhs', like: 'Haskell' },
  { name: 'LaTeX', extensions: 'bib sty cls', like: 'LaTeX' },
  { name: 'Perl', extensions: 't', like: 'Perl' },
  { name: 'Ruby', extensions: 'rake gemspec', like: 'Ruby' },
  { name: 'Scala', extensions: 'sc sbt', like: 'Scala' },
  { name: 'XML', extensions: 'xslt', like: 'XML' }
]
