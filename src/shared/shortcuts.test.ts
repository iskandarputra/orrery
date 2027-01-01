import { describe, expect, it } from 'vitest'
import { DEFAULT_SHORTCUTS, formatShortcut, shortcutFor } from './shortcuts'

describe('shortcuts', () => {
  it('gives no two commands the same keys', () => {
    const keys = Object.values(DEFAULT_SHORTCUTS)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('prefers the one the user chose, and ignores one they cleared', () => {
    expect(shortcutFor('file.save', { 'file.save': 'F2' })).toBe('F2')
    expect(shortcutFor('file.save', { 'file.save': '' })).toBe('CmdOrCtrl+S')
    expect(shortcutFor('no.such', {})).toBeUndefined()
  })

  it('reads the way a keyboard does', () => {
    expect(formatShortcut('CmdOrCtrl+Shift+P')).toBe('Ctrl+Shift+P')
    expect(formatShortcut('CmdOrCtrl+Plus')).toBe('Ctrl++')
    expect(formatShortcut('CmdOrCtrl+P', true)).toBe('Cmd+P')
  })
})
