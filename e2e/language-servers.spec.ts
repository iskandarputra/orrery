import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { closeCleanly, launchApp, openVault } from './helpers'

/**
 * Code answering questions with nothing installed.
 *
 * The other specs drive a stub, which proves the editor and says nothing about
 * whether there is a server to talk to. There was not, on any machine where
 * nobody had installed one, and every spec passed.
 */
let app: ElectronApplication
let page: Page
let vault: string
const originalPath = process.env['PATH']

async function open(file: string): Promise<void> {
  await page.locator('.tree-row--file', { hasText: file }).click()
  await expect(page.locator('.tab--active')).toContainText(file)
}

test.beforeAll(async () => {
  vault = mkdtempSync(join(tmpdir(), 'orrery-servers-'))
  writeFileSync(join(vault, 'package.json'), '{}')
  writeFileSync(join(vault, 'maths.ts'), 'export function double(n: number) {\n  return n * 2\n}\n')
  writeFileSync(
    join(vault, 'main.ts'),
    "import { double } from './maths'\ndouble(4)\nconst wrong: string = 1\nexport { wrong }\n"
  )
  writeFileSync(join(vault, 'script.py'), 'count: int = "three"\n')
  writeFileSync(join(vault, 'style.css'), 'a { color red }\n')
  process.env['PATH'] = '/usr/bin:/bin'
  app = await launchApp()
  page = await app.firstWindow()
  await page.waitForSelector('.app', { timeout: 30_000 })
  await openVault(page, vault, 'main.ts')
})

test.afterAll(async () => {
  await closeCleanly(app, page)
  process.env['PATH'] = originalPath
  rmSync(vault, { recursive: true, force: true })
})

for (const file of ['main.ts', 'script.py', 'style.css']) {
  test(`${file} has its mistake underlined`, async () => {
    await open(file)
    await expect(page.locator('.cm-lintRange-error')).toHaveCount(1, { timeout: 30_000 })
  })
}

test('what Python says about a name is coloured as Python', async () => {
  await open('script.py')
  await expect(page.locator('.cm-lintRange-error')).toHaveCount(1, { timeout: 30_000 })
  await expect(async () => {
    await page.mouse.move(5, 5)
    await page.locator('.cm-line').getByText('int', { exact: true }).hover()
    await expect(page.locator('.cm-or-hover__code span').first()).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 20_000 })
  await expect(page.locator('.cm-or-hover')).not.toContainText('```')
})

test('F12 goes to the function in the other file', async () => {
  await open('main.ts')
  await expect(page.locator('.cm-lintRange-error')).toHaveCount(1, { timeout: 30_000 })
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('F12')
  await expect(page.locator('.tab--active')).toContainText('maths.ts', { timeout: 15_000 })
})
