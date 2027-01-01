import { describe, expect, it } from 'vitest'
import { allServers, languageIdForFile, serverForFile } from './lsp-servers'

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
    ['a.hpp', 'c']
  ])('%s is served by %s', (file, id) => {
    expect(serverForFile(file)?.id).toBe(id)
  })

  it('returns nothing for a language with no server, and for prose', () => {
    expect(serverForFile('notes.md')).toBeNull()
    expect(serverForFile('a.txt')).toBeNull()
    expect(serverForFile('Makefile')).toBeNull()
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
})
