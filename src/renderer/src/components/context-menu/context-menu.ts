import { create } from 'zustand'
import type { IconName } from '../Icon'

export type MenuItem =
  | {
      label: string
      icon?: IconName
      danger?: boolean
      disabled?: boolean
      /** A setting this item turns on and off: ticked when it is on. */
      checked?: boolean
      /** The keys that do the same thing. */
      hint?: string
      onSelect(): void
    }
  | { separator: true }

interface ContextMenuState {
  open: boolean
  x: number
  y: number
  items: MenuItem[]
  /** `x` is where the menu ends rather than where it starts. */
  alignRight: boolean
}

/**
 * Custom in-app context menus (not native Electron menus) so they follow the
 * active theme and can be composed by plugins later.
 */
export const useContextMenu = create<ContextMenuState>(() => ({
  open: false,
  x: 0,
  y: 0,
  items: [],
  alignRight: false
}))

export function openContextMenu(
  event: { clientX: number; clientY: number },
  items: MenuItem[]
): void {
  useContextMenu.setState({
    open: true,
    x: event.clientX,
    y: event.clientY,
    items,
    alignRight: false
  })
}

/** A menu that belongs to a button: under it, lined up with its right edge. */
export function openMenuUnder(button: HTMLElement, items: MenuItem[]): void {
  const box = button.getBoundingClientRect()
  useContextMenu.setState({ open: true, x: box.right, y: box.bottom + 4, items, alignRight: true })
}

export function closeContextMenu(): void {
  useContextMenu.setState({ open: false, items: [] })
}
