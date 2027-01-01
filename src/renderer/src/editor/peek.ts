import { highlightTree } from '@lezer/highlight'
import { StateEffect, StateField, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, keymap, type DecorationSet } from '@codemirror/view'
import { groupByFile, type CodeLocation } from '@core/code-locations'
import { basename } from '@core/paths'
import { invoke } from '@/services/client'
import { findLanguage } from './code-language'
import { docPathFacet } from './doc-context'
import { markdownHighlight } from './theme'

/** Lines of code shown either side of the one a location is on. */
const CONTEXT = 7
/** The whole box, as styles/editor.css lays it out. */
const HEIGHT = 270

interface Peek {
  pos: number
  title: string
  locations: CodeLocation[]
  open(location: CodeLocation): void
}

const setPeek = StateEffect.define<Peek | null>()

export function openPeek(
  view: EditorView,
  title: string,
  locations: CodeLocation[],
  open: (location: CodeLocation) => Promise<void>
): void {
  const pos = view.state.doc.lineAt(view.state.selection.main.head).to
  view.dispatch({
    effects: [
      setPeek.of({ pos, title, locations, open: (location) => void open(location) }),
      // Room for all of it below the line, rather than its top two rows.
      EditorView.scrollIntoView(pos, { y: 'nearest', yMargin: HEIGHT + 20 })
    ]
  })
}

function closePeek(view: EditorView): void {
  view.dispatch({ effects: setPeek.of(null) })
  view.focus()
}

/** The text of a file, from this editor when it is the one being read. */
async function textOf(view: EditorView, path: string): Promise<string> {
  if (view.state.facet(docPathFacet) === path) return view.state.doc.toString()
  return (await invoke('fs:readFile', { path })).content
}

function span(text: string, className: string): HTMLElement {
  const el = document.createElement('span')
  el.className = className
  el.textContent = text
  return el
}

/** The lines around a location, coloured as an editor would colour them. */
async function excerpt(view: EditorView, location: CodeLocation): Promise<DocumentFragment> {
  const text = await textOf(view, location.path)
  const colours: { from: number; to: number; cls: string }[] = []
  const language = await findLanguage(basename(location.path))
    ?.load()
    .catch(() => null)
  if (language) {
    highlightTree(language.language.parser.parse(text), markdownHighlight, (from, to, cls) =>
      colours.push({ from, to, cls })
    )
  }

  const out = document.createDocumentFragment()
  const lines = text.split('\n')
  const first = Math.max(0, location.line - CONTEXT)
  let start = lines.slice(0, first).reduce((sum, line) => sum + line.length + 1, 0)
  let next = colours.findIndex((c) => c.to > start)
  if (next === -1) next = colours.length
  for (let n = first; n < Math.min(lines.length, location.line + CONTEXT + 1); n++) {
    const line = lines[n]!
    const end = start + line.length
    const row = document.createElement('div')
    row.className = `cm-or-peek__line${n === location.line ? ' cm-or-peek__line--target' : ''}`
    row.append(span(String(n + 1), 'cm-or-peek__number'))
    const code = span('', 'cm-or-peek__code')
    let at = start
    for (let i = next; i < colours.length && colours[i]!.from < end; i++) {
      const from = Math.max(colours[i]!.from, at)
      const to = Math.min(colours[i]!.to, end)
      if (to <= from) continue
      if (from > at) code.append(text.slice(at, from))
      code.append(span(text.slice(from, to), colours[i]!.cls))
      at = to
    }
    code.append(text.slice(at, end))
    row.append(code)
    out.append(row)
    start = end + 1
    while (next < colours.length && colours[next]!.to <= start) next++
  }
  return out
}

/**
 * A look at somewhere else, under the line it was asked from.
 *
 * Plain elements rather than a second editor. An editor in here would hold a
 * whole copy of the file and its syntax tree for the sake of fifteen lines
 * nobody can type in.
 */
class PeekWidget extends WidgetType {
  private observer: ResizeObserver | null = null

  constructor(readonly peek: Peek) {
    super()
  }

  override destroy(): void {
    this.observer?.disconnect()
  }

  override get estimatedHeight(): number {
    return HEIGHT
  }

  override eq(other: PeekWidget): boolean {
    return other.peek === this.peek
  }

  override ignoreEvent(): boolean {
    return true
  }

  override toDOM(view: EditorView): HTMLElement {
    const { title, locations, open } = this.peek
    const root = document.createElement('div')
    root.className = 'cm-or-peek'
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-label', title)

    const head = document.createElement('div')
    head.className = 'cm-or-peek__head'
    head.append(span(title, 'cm-or-peek__title'))
    const close = document.createElement('button')
    close.className = 'cm-or-peek__close'
    close.textContent = 'Close'
    close.title = 'Close (Esc)'
    close.onclick = () => closePeek(view)
    head.append(close)

    const body = document.createElement('div')
    body.className = 'cm-or-peek__body'
    const code = document.createElement('div')
    code.className = 'cm-or-peek__text'
    const list = document.createElement('div')
    list.className = 'cm-or-peek__list'

    const items: { location: CodeLocation; button: HTMLButtonElement }[] = []
    let selected = -1
    const select = (index: number): void => {
      const item = items[index]
      if (!item || index === selected) return
      items[selected]?.button.removeAttribute('aria-current')
      selected = index
      item.button.setAttribute('aria-current', 'true')
      item.button.scrollIntoView({ block: 'nearest' })
      void excerpt(view, item.location)
        // Another may have been chosen while this file was being read.
        .then((lines) => selected === index && code.replaceChildren(lines))
        .catch(() => selected === index && code.replaceChildren('This file could not be read.'))
    }

    for (const group of groupByFile(locations)) {
      const name = span(basename(group.path), 'cm-or-peek__file')
      name.title = group.path
      list.append(name)
      for (const location of group.items) {
        const index = items.length
        const button = document.createElement('button')
        button.className = 'cm-or-peek__item'
        button.title = 'Double-click or press Enter to go there'
        button.append(
          span(String(location.line + 1), 'cm-or-peek__number'),
          span(location.text.trim(), 'cm-or-peek__snippet')
        )
        button.onclick = () => select(index)
        button.ondblclick = () => open(location)
        list.append(button)
        items.push({ location, button })
      }
    }

    root.onkeydown = (e) => {
      if (e.key === 'Escape') closePeek(view)
      else if (e.key === 'ArrowDown') select(Math.min(selected + 1, items.length - 1))
      else if (e.key === 'ArrowUp') select(Math.max(selected - 1, 0))
      else if (e.key === 'Enter' && e.target !== close && items[selected]) {
        open(items[selected]!.location)
      } else return
      e.preventDefault()
      e.stopPropagation()
      if (e.key.startsWith('Arrow')) items[selected]?.button.focus()
    }

    body.append(code, list)
    root.append(head, body)

    // As wide as what can be seen. A block is as wide as the longest line, so in
    // a file that does not wrap the list of places was off to the right.
    const fit = (): void => {
      const gutters = view.scrollDOM.querySelectorAll<HTMLElement>(
        '.cm-gutters, .cm-minimap-gutter'
      )
      const taken = [...gutters].reduce((sum, el) => sum + el.offsetWidth, 0)
      root.style.width = `${view.scrollDOM.clientWidth - taken}px`
    }
    this.observer = new ResizeObserver(fit)
    this.observer.observe(view.scrollDOM)
    select(0)
    // Once it is in the page, which is after this returns.
    requestAnimationFrame(() => items[0]?.button.focus({ preventScroll: true }))
    return root
  }
}

const peekField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setPeek)) continue
      if (!effect.value) return Decoration.none
      const widget = new PeekWidget(effect.value)
      return Decoration.set([
        Decoration.widget({ widget, block: true, side: 1 }).range(effect.value.pos)
      ])
    }
    return value.map(tr.changes)
  },
  provide: (field) => EditorView.decorations.from(field)
})

export function peekView(): Extension {
  return [
    peekField,
    keymap.of([
      {
        key: 'Escape',
        run: (view) => {
          if (view.state.field(peekField).size === 0) return false
          closePeek(view)
          return true
        }
      }
    ])
  ]
}
