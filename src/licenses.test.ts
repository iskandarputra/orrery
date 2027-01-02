import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

interface Locked {
  version: string
  name?: string
  license?: string
  dev?: boolean
  optional?: boolean
  devOptional?: boolean
}

const lock = JSON.parse(readFileSync('package-lock.json', 'utf-8')) as {
  packages: Record<string, Locked>
}
const shipped = Object.entries(lock.packages)
  .filter(([folder, p]) => folder && !p.dev && !p.optional && !p.devOptional)
  .map(([folder, p]) => ({ ...p, name: p.name ?? folder.split('node_modules/').pop()! }))

describe('third-party licences', () => {
  it('gathers a text for every package that ships', async () => {
    const script = pathToFileURL(resolve('scripts/make-licenses.mjs')).href
    const { packagesShipped, listOf } = (await import(script)) as {
      packagesShipped(): unknown[]
      listOf(found: unknown[]): string
    }
    const text = listOf(packagesShipped())
    const listed = new Set(text.split('\n').map((line) => line.split(': ')[0]))
    const missing = shipped.map((p) => `${p.name} ${p.version}`).filter((id) => !listed.has(id))
    expect(missing).toEqual([])
    expect(shipped.length).toBeGreaterThan(300)
    // The texts themselves, and not only the names.
    expect(text).toContain('Eclipse Public License - v 2.0')
    expect(text.match(/Permission is hereby granted, free of charge/g)!.length).toBeGreaterThan(100)
  })

  it('is written when the application is packaged', () => {
    expect(readFileSync('electron-builder.yml', 'utf-8')).toMatch(
      /^beforePack: \.\/scripts\/make-licenses\.mjs$/m
    )
  })

  // The notices said there was no copyleft in here for as long as nobody looked.
  it('names every library whose licence is not simply permissive', () => {
    const notices = readFileSync('THIRD-PARTY-NOTICES.md', 'utf-8')
    const unusual = shipped.filter((p) => /GPL|MPL|EPL|CDDL|SSPL|BUSL/i.test(p.license ?? ''))
    expect(unusual.map((p) => p.name)).toContain('elkjs')
    expect(unusual.filter((p) => !notices.includes(`\`${p.name}\``))).toEqual([])
  })
})
