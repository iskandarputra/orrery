import { describe, expect, it } from 'vitest'
import { commandsToOffer, rememberCommand } from './palette-order'

const commands = ['file.new', 'file.save', 'theme.select.nord', 'view.zen'].map((id) => ({ id }))
const ids = (recent: string[], query = ''): string[] =>
  commandsToOffer(commands, recent, query).map((c) => c.id)

describe('commandsToOffer', () => {
  it('puts what was run lately first, newest first, and lists it once', () => {
    expect(ids(['view.zen', 'file.save'])).toEqual(['view.zen', 'file.save', 'file.new'])
  })

  it('leaves themes out until something is typed', () => {
    expect(ids([])).not.toContain('theme.select.nord')
    expect(ids([], 'nord')).toContain('theme.select.nord')
  })

  it('skips a remembered command that no longer exists', () => {
    expect(ids(['gone.away'])).toEqual(['file.new', 'file.save', 'view.zen'])
  })
})

describe('rememberCommand', () => {
  it('moves a repeat to the front and keeps the list short', () => {
    expect(rememberCommand(['a', 'b', 'c'], 'c')).toEqual(['c', 'a', 'b'])
    expect(rememberCommand([...'abcdefgh'], 'z')).toEqual(['z', ...'abcdefg'])
  })
})
