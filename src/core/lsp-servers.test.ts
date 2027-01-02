import { describe, expect, it } from 'vitest'
import { EXTERNAL_SERVERS } from './lsp-external'
import { allServers, howToGet, languageIdForFile, serverForFile } from './lsp-servers'

describe('serverForFile', () => {
  it.each([
    ['/vault/a.ts', 'typescript'],
    ['a.js', 'typescript'],
    ['A.TSX', 'typescript'],
    ['a.py', 'python'],
    ['a.scss', 'css'],
    ['a.yml', 'yaml'],
    ['a.sh', 'shell'],
    ['a.rs', 'rust'],
    ['a.hpp', 'c'],
    ['Dockerfile', 'docker'],
    ['Dockerfile.dev', 'docker'],
    ['go.mod', 'go'],
    ['CMakeLists.txt', 'cmake'],
    ['/vault/Makefile', 'make'],
    ['Main.java', 'java'],
    ['a.R', 'r'],
    ['a.zig', 'zig']
  ])('%s is served by %s', (file, id) => {
    expect(serverForFile(file)?.id).toBe(id)
  })

  it('returns nothing for a language with no server, and for prose', () => {
    expect(serverForFile('notes.md')).toBeNull()
    expect(serverForFile('a.txt')).toBeNull()
  })
})

describe('languageIdForFile', () => {
  it.each([
    ['a.ts', 'typescript'],
    // Announced as `typescript`, every tag in it was a syntax error.
    ['a.tsx', 'typescriptreact'],
    ['a.js', 'javascript'],
    ['a.json', 'json'],
    ['tsconfig.json', 'jsonc'],
    ['tsconfig.web.json', 'jsonc'],
    ['a.sv', 'systemverilog'],
    ['a.proto', 'proto'],
    ['Dockerfile.dev', 'dockerfile'],
    ['a.md', null]
  ])('%s is %s', (file, id) => {
    expect(languageIdForFile(file)).toBe(id)
  })
})

describe('allServers', () => {
  it('can say how to get any that does not ship with the app', () => {
    for (const server of allServers().filter((s) => !s.script)) {
      expect(server.install.length, server.label).toBeGreaterThan(0)
    }
  })

  it('has no duplicate ids', () => {
    const ids = allServers().map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  // A second claim on a file is dropped without a word, and that server is
  // then one nobody can start.
  it('gives each file to one server', () => {
    for (const { id, files } of EXTERNAL_SERVERS) {
      for (const file of files.split(' ')) {
        const name = file.split(':')[0]!
        expect(serverForFile(name.startsWith('.') ? `a${name}` : name)?.id, file).toBe(id)
      }
    }
  })

  it('says how to get one, as a command or as an address', () => {
    const say = (id: string): string => howToGet(allServers().find((s) => s.id === id)!)
    expect(say('ruby')).toBe('To get it, run: gem install ruby-lsp')
    expect(say('zig')).toBe('Get it from zigtools.org/zls/install')
  })
})
