/** What the command palette offers before anything has been typed. */

const REMEMBERED = 8

/** `id` at the front of the commands run lately, each listed once. */
export function rememberCommand(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((other) => other !== id)].slice(0, REMEMBERED)
}

/** One of the commands that pick a theme, which there are more of than anything else. */
const isTheme = (id: string): boolean => id.startsWith('theme.select.')

/**
 * The commands to list for what has been typed.
 *
 * With nothing typed: the ones run lately, then the rest in their own order,
 * and no themes. Twenty-eight of those filled the first screen of a list
 * nobody had asked a question of yet; "Change Theme" opens them. Typing looks
 * through everything, so a theme's name still finds it.
 */
export function commandsToOffer<T extends { id: string }>(
  commands: readonly T[],
  recent: readonly string[],
  query: string
): T[] {
  if (query.trim()) return [...commands]
  const byId = new Map(commands.map((command) => [command.id, command]))
  const first = recent.flatMap((id) => byId.get(id) ?? [])
  const shown = new Set(first)
  return [...first, ...commands.filter((c) => !shown.has(c) && !isTheme(c.id))]
}
