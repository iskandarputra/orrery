import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { closeCleanly, launchApp, openVault } from './helpers'

/** Where the interface is loaded from, and the thread the graph is built on. */
let app: ElectronApplication
let page: Page
let vault: string
let errors = ''

test.beforeAll(async () => {
  vault = mkdtempSync(join(tmpdir(), 'orrery-appscheme-'))
  writeFileSync(join(vault, 'A.md'), 'to [[B]]\n')
  writeFileSync(join(vault, 'B.md'), 'to [[A]]\n')
  app = await launchApp()
  app.process().stderr?.on('data', (chunk: Buffer) => (errors += chunk.toString()))
  page = await app.firstWindow()
  await page.waitForSelector('.app', { timeout: 30_000 })
  await openVault(page, vault, 'A.md')
})

test.afterAll(async () => {
  await closeCleanly(app, page)
  rmSync(vault, { recursive: true, force: true })
})

const status = (url: string): Promise<number> =>
  page.evaluate((u) => fetch(u).then((r) => r.status), url)

test('the interface has an origin of its own', async () => {
  expect(await page.evaluate(() => location.origin)).toBe('orrery-app://app')
  expect(await status('orrery-app://app/index.html')).toBe(200)
})

test('the scheme serves the renderer and nothing beside it', async () => {
  // `out/main/index.js` is real and one folder up. Escaped, because the URL
  // parser settles a plain `..` before anything here could refuse it.
  for (const path of ['..%2Fmain%2Findex.js', '%2Fetc%2Fhostname', 'nothing-here.js', '']) {
    expect(await status(`orrery-app://app/${path}`), path).toBe(404)
  }
})

test('the graph comes from its own thread, not from the fallback', async () => {
  const graph = await page.evaluate(
    (rootPath) => window.orrery.invoke('workspace:graph', { rootPath }),
    vault
  )
  expect(graph.edges).toHaveLength(2)
  // The fallback gives the same answer, so only what it logs tells them apart.
  expect(errors).not.toContain('Graph thread failed')
})
