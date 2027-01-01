import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/settings'
import { keepUnchanged, sameForEditor } from './settings-identity'

/** What main's reply looks like from here: equal, and sharing nothing. */
const overIpc = <T>(value: T): T => structuredClone(value)

describe('keepUnchanged', () => {
  it('gives back the same object when a reply only confirms what is held', () => {
    expect(keepUnchanged(defaultSettings, overIpc(defaultSettings))).toBe(defaultSettings)
  })

  it('takes what changed and keeps the rest by identity', () => {
    const reply = overIpc({ ...defaultSettings, zoomLevel: 3 })
    const kept = keepUnchanged(defaultSettings, reply)
    expect(kept.zoomLevel).toBe(3)
    expect(kept.editor).toBe(defaultSettings.editor)
  })

  it('sees a change nested inside a value', () => {
    const editor = { ...defaultSettings.editor, fontSize: defaultSettings.editor.fontSize + 1 }
    const kept = keepUnchanged(defaultSettings, overIpc({ ...defaultSettings, editor }))
    expect(kept.editor).toEqual(editor)
  })

  it('sees an array grow, shrink and reorder', () => {
    for (const next of [['a'], ['a', 'b', 'c'], ['b', 'a'], []]) {
      expect(keepUnchanged({ list: ['a', 'b'] }, { list: next }).list).toEqual(next)
    }
  })

  it('tells a key that went away from one that is undefined', () => {
    const before: Record<string, unknown> = { map: { a: undefined } }
    expect(keepUnchanged(before, { map: { b: undefined } })['map']).toEqual({ b: undefined })
    expect(keepUnchanged({ x: 1, y: 2 } as object, { x: 1 })).toEqual({ x: 1 })
  })
})

describe('sameForEditor', () => {
  it('ignores the app writing down where it is', () => {
    const session = { openPaths: ['/vault/a.ts'], activePath: '/vault/a.ts' }
    expect(sameForEditor(defaultSettings, { ...defaultSettings, session })).toBe(true)
  })

  it('notices every preference, including ones only a plugin would read', () => {
    const editor = { ...defaultSettings.editor }
    const markdown = { ...defaultSettings.markdown }
    expect(sameForEditor(defaultSettings, { ...defaultSettings, editor })).toBe(false)
    expect(sameForEditor(defaultSettings, { ...defaultSettings, markdown })).toBe(false)
    const highContrastCode = !defaultSettings.highContrastCode
    expect(sameForEditor(defaultSettings, { ...defaultSettings, highContrastCode })).toBe(false)
  })
})
