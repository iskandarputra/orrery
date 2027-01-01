import { execFileSync } from 'node:child_process'
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { closeCleanly, launchApp, openVault } from './helpers'

/**
 * Asking about the name under the cursor, and about the file it is in.
 *
 * The language server is the stub the other spec uses, so what is tested is
 * everything between a key and an answer on screen. git is the real one.
 */

let app: ElectronApplication
let page: Page
let vault: string
let binDir: string
let originalPath: string | undefined

const active = (): ReturnType<Page['locator']> => page.locator('.tab--active')

async function runCommand(commandId: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, id) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', { commandId: id })
  }, commandId)
}

async function open(file: string): Promise<void> {
  await page.locator('.tree-row--file', { hasText: file }).click()
  await expect(active()).toContainText(file)
  await expect(page.locator('.cm-content')).toBeVisible({ timeout: 15_000 })
}

/** The cursor on `thing`, which is what the stub calls the first name. */
async function onName(): Promise<void> {
  await open('code.ts')
  // The stub flags the word BAD, so a mark means it has the file and will answer.
  await expect(page.locator('.cm-lintRange-error')).toHaveCount(1, { timeout: 20_000 })
  await page.locator('.cm-content').click()
  await page.keyboard.press('Control+Home')
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowRight')
}

test.beforeAll(async () => {
  vault = mkdtempSync(join(tmpdir(), 'orrery-nav-'))
  const git = (...args: string[]): void => {
    execFileSync('git', args, { cwd: vault, stdio: 'ignore' })
  }
  git('init', '-q')
  git('config', 'user.email', 'test@example.com')
  git('config', 'user.name', 'Ada Lovelace')
  git('config', 'commit.gpgsign', 'false')
  writeFileSync(join(vault, 'code.ts'), 'const thing = 1\nconst BAD = thing\n')
  writeFileSync(join(vault, 'target.ts'), 'export const target = 1\n// and after it\n')
  writeFileSync(join(vault, 'Note.md'), '# A note\n\nwith words\n')
  writeFileSync(join(vault, 'plain.txt'), 'no server for this\n')
  git('add', '.')
  git('commit', '-qm', 'the first version')
  writeFileSync(join(vault, 'code.ts'), 'const thing = 2\nconst BAD = thing\n')
  git('commit', '-qam', 'make it two')

  binDir = mkdtempSync(join(tmpdir(), 'orrery-nav-bin-'))
  const stub = resolve('e2e/fixtures/stub-language-server.mjs')
  const shim = join(binDir, 'typescript-language-server')
  writeFileSync(shim, `#!/bin/sh\nexec node ${JSON.stringify(stub)} "$@"\n`)
  chmodSync(shim, 0o755)
  originalPath = process.env['PATH']
  process.env['PATH'] = `${binDir}:${originalPath ?? ''}`

  app = await launchApp()
  page = await app.firstWindow()
  await page.setViewportSize({ width: 1300, height: 850 })
  await page.waitForSelector('.app', { timeout: 30_000 })
  await openVault(page, vault, 'code.ts')
})

test.afterAll(async () => {
  await closeCleanly(app, page)
  if (originalPath !== undefined) process.env['PATH'] = originalPath
  rmSync(vault, { recursive: true, force: true })
  rmSync(binDir, { recursive: true, force: true })
})

test('peek shows the definition without leaving the file, and Escape puts it away', async () => {
  await onName()
  await page.keyboard.press('Alt+F12')
  const peek = page.locator('.cm-or-peek')
  await expect(peek).toBeVisible({ timeout: 15_000 })
  await expect(peek).toContainText('1 definition of thing')
  await expect(peek.locator('.cm-or-peek__line--target')).toContainText('export const target = 1')
  await expect(active()).toContainText('code.ts')

  await page.keyboard.press('Escape')
  await expect(peek).toHaveCount(0)
  // And the cursor is back where it was, ready to type.
  await expect(page.locator('.cm-content')).toBeFocused()
})

test('peeking at references, the arrows choose one and Enter goes there', async () => {
  await onName()
  await page.keyboard.press('Shift+F12')
  const peek = page.locator('.cm-or-peek')
  await expect(peek).toContainText('2 references to thing', { timeout: 15_000 })
  await expect(peek.locator('.cm-or-peek__item')).toHaveCount(2)
  await expect(peek.locator('.cm-or-peek__item').first()).toBeFocused()

  await page.keyboard.press('ArrowDown')
  await expect(peek.locator('.cm-or-peek__line--target')).toContainText('export const target')
  await page.keyboard.press('Enter')
  await expect(active()).toContainText('target.ts', { timeout: 15_000 })
})

test('going back returns to the line the jump was made from', async () => {
  await onName()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('F12')
  await expect(active()).toContainText('target.ts', { timeout: 15_000 })
  await page.keyboard.press('Control+Alt+-')
  await expect(active()).toContainText('code.ts', { timeout: 15_000 })
  await expect(page.locator('.status-bar')).toContainText('Ln 2')
})

test('all references are listed in the panel, and stay there after going to one', async () => {
  await onName()
  await page.keyboard.press('Shift+Alt+F12')
  const list = page.locator('.references')
  await expect(list).toContainText('2 references to thing in 2 files', { timeout: 15_000 })
  await list.locator('.result-snippet', { hasText: 'export const target' }).click()
  await expect(active()).toContainText('target.ts', { timeout: 15_000 })
  await expect(list.locator('.result-snippet')).toHaveCount(2)
})

test('a right click asks about the name that was clicked', async () => {
  await onName()
  await page.keyboard.press('Control+Home')
  // The word itself, by its own box: the stub's error mark is drawn round it.
  await page.locator('.cm-lintRange-error').click({ button: 'right' })
  const menu = page.locator('.ctx-menu')
  await expect(menu).toContainText('Go to source definition')
  await menu.getByRole('menuitem', { name: 'Peek definition' }).click()
  await expect(page.locator('.cm-or-peek')).toContainText('definition of BAD', { timeout: 15_000 })
  await page.keyboard.press('Escape')
})

test('annotations name who last changed each line, and open what they did', async () => {
  await open('code.ts')
  await page.locator('.header-bar__more').click()
  await page.locator('.ctx-menu button', { hasText: 'File annotations' }).click()
  const marks = page.locator('.cm-or-annotation--commit')
  await expect(marks).toHaveCount(2, { timeout: 15_000 })
  await expect(marks.first()).toContainText('Ada Lovelace')
  await expect(marks.first()).toHaveAttribute('title', /^make it two/)
  await expect(marks.nth(1)).toHaveAttribute('title', /^the first version/)

  await marks.first().click()
  await expect(active()).toContainText('code.ts @')
  await page.keyboard.press('Control+w')

  // Off again, and the column goes with it.
  await open('code.ts')
  await page.locator('.header-bar__more').click()
  await page.locator('.ctx-menu button', { hasText: 'File annotations' }).click()
  await expect(marks).toHaveCount(0)
  const width = await page
    .locator('.cm-or-annotations')
    .evaluate((el) => el.getBoundingClientRect().width)
  expect(width).toBe(0)
})

test('file history lists the commits that changed this file', async () => {
  await open('code.ts')
  await page.locator('.header-bar__more').click()
  await page.locator('.ctx-menu button', { hasText: 'File history' }).click()
  const commits = page.locator('.file-history__commit')
  await expect(commits).toHaveCount(2, { timeout: 15_000 })
  await expect(commits.first()).toContainText('make it two')

  await open('target.ts')
  await expect(commits).toHaveCount(1, { timeout: 15_000 })

  // Opening one shows what it did, and leaves the list to go on with.
  await commits.first().click()
  await expect(active()).toContainText('target.ts @')
  await expect(commits).toHaveCount(1)
})

test('a file no server reads says so, rather than finding nothing', async () => {
  await open('plain.txt')
  await page.locator('.cm-content').click()
  await page.keyboard.press('F12')
  await expect(page.locator('.toast').last()).toContainText('nothing to look up')
})

/**
 * Everything that writes markdown, run over a source file.
 *
 * Checked by what the file says afterwards and not by what the menu lists: the
 * menu was one way to these of several, and hiding them there left the rest.
 */
test('nothing meant for notes can change a code file', async () => {
  await open('code.ts')
  const content = page.locator('.cm-content')
  const before = await content.innerText()
  for (const id of [
    'format.highlight',
    'format.unwrapParagraphs',
    'format.table',
    'note.extractSelection',
    'note.insertTemplate',
    'block.moveUp',
    'block.moveDown'
  ]) {
    await content.click()
    await page.keyboard.press('Control+a')
    await runCommand(id)
    await expect(page.locator('.toast').last()).toContainText('works in notes only')
    expect(await content.innerText(), id).toBe(before)
  }
  await expect(page.locator('.tab__close--dirty')).toHaveCount(0)
})

test('the palette leaves out what would do nothing here', async () => {
  const offered = async (): Promise<string> => {
    await runCommand('app.commandPalette')
    await page.locator('.palette__input').fill('highlight selection')
    const text = await page.locator('.palette').innerText()
    await page.keyboard.press('Escape')
    return text
  }
  await open('code.ts')
  expect(await offered()).not.toContain('Highlight selection')
  await open('Note.md')
  expect(await offered()).toContain('Highlight selection')
})

test('the formatting bar is there for a note and gone for code', async () => {
  await open('Note.md')
  await runCommand('view.toggleFormattingBar')
  const bar = page.locator('.formatting-toolbar')
  await expect(bar).toBeVisible()
  await open('code.ts')
  await expect(bar).toHaveCount(0)
  await open('Note.md')
  await expect(bar).toBeVisible()
  await runCommand('view.toggleFormattingBar')
})

test('a right click in a search box is about the box', async () => {
  await open('Note.md')
  await runCommand('view.toggleSearch')
  const box = page.locator('.gsearch input').first()
  await box.fill('words')
  await box.dblclick()
  await box.click({ button: 'right' })
  const menu = page.locator('.ctx-menu')
  await expect(menu).toContainText('Paste')
  await expect(menu).not.toContainText('Bold')
  await menu.getByRole('menuitem', { name: 'Select all' }).click()
  await page.keyboard.press('Delete')
  await expect(box).toHaveValue('')
  await expect(page.locator('.cm-content')).toContainText('A note')
})
