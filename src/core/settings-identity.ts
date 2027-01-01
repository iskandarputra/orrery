/**
 * Telling a settings write that matters from one that does not.
 *
 * The window replaces its settings object twice per write: once when it asks,
 * and again with main's reply, which has crossed a process boundary and so
 * shares no object with what it replaces. Anything comparing by identity then
 * sees every setting change, twice, whenever one does.
 */

/** Structural equality over plain JSON values, which is all settings hold. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  return keys.every((key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]))
}

/**
 * `next`, holding on to the objects of `previous` wherever a top-level value
 * came back equal, and `previous` itself when all of them did.
 */
export function keepUnchanged<S extends object>(previous: S, next: S): S {
  const keys = Object.keys(next) as (keyof S)[]
  let same = keys.length === Object.keys(previous).length
  const out = { ...next }
  for (const key of keys) {
    if (Object.hasOwn(previous, key) && sameValue(previous[key], next[key])) {
      out[key] = previous[key]
    } else {
      same = false
    }
  }
  return same ? previous : out
}

/**
 * Settings that record what the app is doing rather than how it should behave.
 *
 * Listed by what is left out, not by what the editor reads, because plugins are
 * handed the whole settings object and may read any preference in it. A new
 * setting that is missing here costs a rebuild; one wrongly added here would
 * leave a plugin showing the old value.
 */
const APP_STATE = new Set<string>([
  'session',
  'window',
  'workspaces',
  'recentFiles',
  'recentFolders',
  'lastOpenedFolder',
  'bookmarks',
  'recentCommands',
  'sidebar',
  'rightPanel',
  'zoomLevel',
  'htmlTrust'
])

/**
 * Whether an editor built for `a` is still right for `b`.
 *
 * Rebuilding is not free and not invisible: it destroys every view plugin, and
 * a hover waiting out its delay dies with the plugin that was timing it. The
 * session is saved 400ms after a tab opens, so pointing at a symbol in a file
 * just opened showed nothing, and the hover test failed on CI because of it.
 */
export function sameForEditor(a: object, b: object): boolean {
  if (a === b) return true
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (!APP_STATE.has(key) && left[key] !== right[key]) return false
  }
  return true
}
