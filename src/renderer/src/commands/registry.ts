import type { EditorView } from '@codemirror/view'
import { commandFits, whyNot, type CommandScope, type OpenDocument } from '@core/command-scope'
import type { AppState } from '@/state/store'

export interface CommandContext {
  store: () => AppState
  view: () => EditorView | null
}

export interface Command {
  id: string
  /** Human label — used by menus today, the command palette tomorrow. */
  title: string
  /** The documents it works in. Left out, it works anywhere. */
  scope?: CommandScope
  run(ctx: CommandContext): void | Promise<void>
}

function openDocument({ store, view }: CommandContext): OpenDocument | null {
  const { activeId, buffers } = store()
  const buffer = activeId ? buffers[activeId] : undefined
  return buffer ? { kind: buffer.kind, readOnly: view()?.state.readOnly ?? false } : null
}

/**
 * Command pattern: menus, keyboard shortcuts and any future palette are just
 * dispatchers over this one behavior table.
 */
export function createCommandRegistry(ctx: CommandContext) {
  const commands = new Map<string, Command>()

  return {
    register(...items: Command[]): void {
      for (const command of items) {
        if (commands.has(command.id)) {
          throw new Error(`Command already registered: ${command.id}`)
        }
        commands.set(command.id, command)
      }
    },
    execute(id: string): void {
      const command = commands.get(id)
      if (!command) {
        console.warn(`Unknown command: ${id}`)
        return
      }
      const open = openDocument(ctx)
      if (!commandFits(command.scope, open)) {
        ctx.store().showToast(whyNot(command.title, command.scope!, open), 'info')
        return
      }
      void command.run(ctx)
    },
    /** The commands that would do something to what is in front. */
    available(): Command[] {
      const open = openDocument(ctx)
      return [...commands.values()].filter((command) => commandFits(command.scope, open))
    },
    getAll(): Command[] {
      return [...commands.values()]
    }
  }
}

export type CommandRegistry = ReturnType<typeof createCommandRegistry>
