import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { closeCleanly, launchApp, openVault } from './helpers'

/**
 * What happens to text that arrives while a file is being read or written.
 *
 * Each of these is a few milliseconds wide on a fast disk, which is why one
 * only ever showed as a test failing now and then on CI. The answer from main
 * is held back here, so the gap is wide enough to type in every time.
 */
let app: ElectronApplication
let page: Page
let vault: string

const content = (): ReturnType<Page['locator']> => page.locator('.cm-content')
const dirtyDot = (): ReturnType<Page['locator']> => page.locator('.tab--active .tab__dirty-dot')

async function runCommand(commandId: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, id) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', { commandId: id })
  }, commandId)
}

/** Do the work at once and hold the answer until `release`, once. */
async function hold(channel: string): Promise<{ held(): Promise<void>; release(): Promise<void> }> {
  await app.evaluate(({ ipcMain }, name) => {
    type Handler = (...args: unknown[]) => Promise<unknown>
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })
      ._invokeHandlers
    const original = handlers.get(name)!
    const state = { held: false, release: (): void => {} }
    ;(globalThis as Record<string, unknown>)[`hold:${name}`] = state
    handlers.set(name, async (...args) => {
      handlers.set(name, original)
      const answer = await original(...args)
      await new Promise<void>((resolve) => {
        state.release = resolve
        state.held = true
      })
      return answer
    })
  }, channel)
  const state = (): Promise<boolean> =>
    app.evaluate(
      (_e, name) => (globalThis as unknown as Record<string, { held: boolean }>)[name]!.held,
      `hold:${channel}`
    )
  return {
    held: () => expect.poll(state, { timeout: 10_000 }).toBe(true),
    release: () =>
      app.evaluate((_e, name) => {
        ;(globalThis as unknown as Record<string, { release(): void }>)[name]!.release()
      }, `hold:${channel}`)
  }
}

async function open(name: string): Promise<void> {
  await page.locator('.tree-row--file', { hasText: name }).click()
  await expect(page.locator('.tab--active')).toContainText(name)
  await content().click()
  await page.keyboard.press('Control+End')
}

test.beforeAll(async () => {
  vault = mkdtempSync(join(tmpdir(), 'orrery-races-'))
  for (const name of ['Reload', 'Save', 'One', 'Two']) {
    writeFileSync(join(vault, `${name}.md`), `body of ${name}\n`)
  }
  app = await launchApp()
  page = await app.firstWindow()
  await page.waitForSelector('.app', { timeout: 30_000 })
  await openVault(page, vault, 'Save.md')
})

test.afterAll(async () => {
  await closeCleanly(app, page)
  rmSync(vault, { recursive: true, force: true })
})

test('text typed while a changed file is being read again is kept', async () => {
  await open('Reload.md')
  const read = await hold('fs:readFile')
  writeFileSync(join(vault, 'Reload.md'), 'changed by something else\n')
  await read.held()
  await page.keyboard.type('typed meanwhile')
  await read.release()

  await page.waitForTimeout(500)
  await expect(content()).toContainText('typed meanwhile')
  await expect(dirtyDot()).toHaveCount(1)
})

test('a changed file is still read again when nothing was typed', async () => {
  await open('One.md')
  writeFileSync(join(vault, 'One.md'), 'body of One, changed elsewhere\n')
  await expect(content()).toContainText('changed elsewhere', { timeout: 10_000 })
  await expect(dirtyDot()).toHaveCount(0)
})

test('text typed while a save is being written is not called saved', async () => {
  await open('Save.md')
  await page.keyboard.type('before')
  const write = await hold('fs:writeFile')
  await runCommand('file.save')
  await write.held()
  await page.keyboard.type(' during')
  await write.release()

  // Long enough for the folder watcher to report the save and have it read.
  await page.waitForTimeout(1000)
  await expect(content()).toContainText('before during')
  await expect(dirtyDot()).toHaveCount(1)

  await runCommand('file.save')
  await expect(dirtyDot()).toHaveCount(0)
  expect(readFileSync(join(vault, 'Save.md'), 'utf-8')).toContain('before during')
})

test('a version cannot be restored before it has been read', async () => {
  for (const name of ['One.md', 'Two.md']) {
    await open(name)
    await page.keyboard.type(` saved ${name}`)
    await runCommand('file.save')
    await expect(dirtyDot()).toHaveCount(0)
  }
  // Look at one note's history, so there is something left over to get wrong.
  await open('One.md')
  await runCommand('note.history')
  await expect(page.locator('.history__preview pre')).toContainText('saved One.md')
  await page.keyboard.press('Escape')

  await open('Two.md')
  const read = await hold('history:read')
  await runCommand('note.history')
  await read.held()
  await expect(page.locator('.history__item')).toHaveCount(1)
  await expect(page.locator('.history__preview')).not.toContainText('One.md')
  await expect(page.locator('.history__restore')).toBeDisabled()

  await read.release()
  await expect(page.locator('.history__preview pre')).toContainText('saved Two.md')
  await page.locator('.history__restore').click()
  await expect(content()).toContainText('saved Two.md')
  await expect(content()).not.toContainText('One')
})
