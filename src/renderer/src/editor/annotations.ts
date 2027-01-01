import { RangeSet, StateEffect, StateField, type Extension } from '@codemirror/state'
import { GutterMarker, gutter, type EditorView } from '@codemirror/view'
import { ago, isUncommitted, type BlameLine } from '@core/git-blame'
import { appState } from '@/state/app-state-access'
import { invoke } from '@/services/client'
import { docPathFacet } from './doc-context'

const setAnnotations = StateEffect.define<RangeSet<GutterMarker>>()

/** One line's commit, in words on the first line of a run and blank below it. */
class AnnotationMarker extends GutterMarker {
  constructor(
    readonly line: BlameLine,
    readonly first: boolean
  ) {
    super()
  }

  override eq(other: AnnotationMarker): boolean {
    return other.line.hash === this.line.hash && other.first === this.first
  }

  override toDOM(): Node {
    const { line } = this
    if (!this.first || isUncommitted(line)) {
      const blank = document.createElement('span')
      blank.className = 'cm-or-annotation'
      if (this.first) blank.textContent = 'Not committed yet'
      return blank
    }
    const button = document.createElement('button')
    button.className = 'cm-or-annotation cm-or-annotation--commit'
    const when = new Date(line.time * 1000).toLocaleString()
    button.title = `${line.subject}\n${line.author}, ${when}\n${line.hash.slice(0, 7)}`
    const author = document.createElement('span')
    author.className = 'cm-or-annotation__author'
    author.textContent = line.author
    const date = document.createElement('span')
    date.textContent = ago(line.time, Date.now() / 1000)
    button.append(author, date)
    button.onclick = () => appState().openDiff(line.path, false, line.hash)
    return button
  }
}

/** Anchored to positions, as the change bars are, so they move with the text. */
const annotationField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(setAnnotations)) return effect.value
    return value.map(tr.changes)
  }
})

/** Who last changed each line, beside it. Takes no room until it is turned on. */
export function annotations(): Extension {
  return [
    annotationField,
    gutter({
      class: 'cm-or-annotations',
      markers: (view) => view.state.field(annotationField)
    })
  ]
}

/** Put the annotations in this view, or take them out, to match the switch. */
export async function refreshAnnotations(view: EditorView): Promise<void> {
  const path = view.state.facet(docPathFacet)
  const current = view.state.field(annotationField, false)
  if (!path || !current) return
  if (!appState().annotationsOn) {
    if (current.size > 0) view.dispatch({ effects: setAnnotations.of(RangeSet.empty) })
    return
  }
  const lines = await invoke('git:blame', { path }).catch((): BlameLine[] => [])
  // The pane may be showing another file by now, or the switch may be off again.
  if (view.state.facet(docPathFacet) !== path || !appState().annotationsOn) return
  const { doc } = view.state
  const marks = lines
    .slice(0, doc.lines)
    .map((line, i) =>
      new AnnotationMarker(line, line.hash !== lines[i - 1]?.hash).range(doc.line(i + 1).from)
    )
  view.dispatch({ effects: setAnnotations.of(RangeSet.of(marks)) })
  if (lines.length === 0) {
    appState().showToast('Git has no history for this file yet', 'info')
  }
}
