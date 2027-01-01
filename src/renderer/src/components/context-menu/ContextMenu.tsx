import { useEffect, useLayoutEffect, useRef } from 'react'
import { Icon } from '../Icon'
import { closeContextMenu, useContextMenu } from './context-menu'

export function ContextMenu(): React.JSX.Element | null {
  const { open, x, y, items, alignRight } = useContextMenu()
  const ref = useRef<HTMLDivElement>(null)

  // Clamp into the viewport imperatively — the menu is a transient popup, so
  // positioning the DOM node directly avoids a render round-trip.
  useLayoutEffect(() => {
    const el = ref.current
    if (!open || !el) return
    const rect = el.getBoundingClientRect()
    const left = alignRight ? x - rect.width : x
    // Both edges: a menu lined up with a button on the left runs off that side.
    el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - rect.width - 8))}px`
    el.style.top = `${Math.min(y, window.innerHeight - rect.height - 8)}px`
  }, [open, x, y, items, alignRight])

  useEffect(() => {
    if (!open) return
    const dismiss = (): void => closeContextMenu()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        // The menu's alone. It is gone by the time the file tree hears the
        // same key, which then cleared the selection the menu was about.
        e.preventDefault()
        e.stopPropagation()
        closeContextMenu()
        return
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      // Taken before the editor sees it, or the caret moves behind the menu.
      e.preventDefault()
      e.stopPropagation()
      const choices = [...(ref.current?.querySelectorAll('button:enabled') ?? [])] as HTMLElement[]
      const at = choices.indexOf(document.activeElement as HTMLElement)
      const step = e.key === 'ArrowDown' ? 1 : -1
      const next = at < 0 ? (step > 0 ? 0 : choices.length - 1) : at + step
      choices[(next + choices.length) % choices.length]?.focus()
    }
    window.addEventListener('mousedown', dismiss)
    window.addEventListener('blur', dismiss)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', dismiss)
    return () => {
      window.removeEventListener('mousedown', dismiss)
      window.removeEventListener('blur', dismiss)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', dismiss)
    }
  }, [open])

  if (!open) return null

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: x, top: y }}
      role="menu"
      onMouseDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) =>
        'separator' in item ? (
          <div key={i} className="ctx-menu__sep" />
        ) : (
          <button
            key={i}
            role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={item.checked}
            disabled={item.disabled}
            className={`ctx-menu__item${item.danger ? ' ctx-menu__item--danger' : ''}`}
            onClick={() => {
              closeContextMenu()
              item.onSelect()
            }}
          >
            <span className="ctx-menu__icon">
              {item.checked ? (
                <Icon name="check" size={14} />
              ) : (
                item.icon && <Icon name={item.icon} size={14} />
              )}
            </span>
            {item.label}
            {item.hint && <kbd className="ctx-menu__hint">{item.hint}</kbd>}
          </button>
        )
      )}
    </div>
  )
}
