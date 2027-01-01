import { builtinCommands } from './commands/builtins'
import { openContextMenu } from './components/context-menu/context-menu'
import { buildEditorMenu } from './components/editor-menu'
import { editorMenuActions, menuPlaceAt } from './components/editor-menu-actions'
import { createCommandRegistry, type CommandRegistry } from './commands/registry'
import { getActiveView } from './editor/active-view'
import { routeDiagnostics } from './editor/lsp-session'
import type { OrreryPlugin } from './plugins/api'
import { builtinPlugins } from './plugins/builtins'
import { activatePlugins } from './plugins/registry'
import { surfaceCreateCommands } from './plugins/surface-commands'
import { invoke, on } from './services/client'
import { startTooltips } from './services/tooltips'
import { flushSession } from './state/documents'
import { useStore } from './state/store'

/**
 * Wires the app together once at startup: command registry, main-process
 * event subscriptions, settings load and workspace restore.
 */
let globalRegistry: CommandRegistry | null = null

/** The app's command registry (set once by bootstrap; used by the palette). */
export function getRegistry(): CommandRegistry | null {
  return globalRegistry
}

export function bootstrap(): CommandRegistry {
  const registry = createCommandRegistry({
    store: () => useStore.getState(),
    view: () => getActiveView()
  })
  registry.register(...builtinCommands)
  globalRegistry = registry

  activatePlugins(builtinPlugins, {
    registerCommand: (command) => registry.register(command),
    store: useStore
  })
  // After activation, not during: a surface's create command is derived from
  // what it registered, so the registry has to be populated first.
  for (const command of surfaceCreateCommands()) registry.register(command)

  // User plugins: <userData>/plugins/*.js — each calls orrery.register({...}).
  // Trusted local code, same model as Obsidian community plugins.
  void invoke('plugins:list', undefined).then((files) => {
    for (const file of files) {
      try {
        const plugins: OrreryPlugin[] = []
        new Function('orrery', file.source)({
          register: (p: OrreryPlugin) => plugins.push(p)
        })
        activatePlugins(plugins, {
          registerCommand: (command) => registry.register(command),
          store: useStore
        })
        if (plugins.length) console.info(`Loaded plugin ${file.name}`)
      } catch (err) {
        console.error(`Plugin ${file.name} failed:`, err)
      }
    }
  })

  // Every labelled control gets a tooltip that appears when you look at it
  // rather than a second later; the operating system's own delay cannot be
  // shortened from a page.
  startTooltips()

  on('menu:command', ({ commandId }) => registry.execute(commandId))
  on('window:closeRequested', () => void useStore.getState().handleWindowCloseRequest())
  on('fs:changed', ({ events }) => useStore.getState().onFsChanged(events))
  on('settings:changed', (changed) => useStore.getState().adoptSettings(changed))
  // Only the vault on screen: a change reported for the folder that was open a
  // moment ago is about a repository nobody is looking at now.
  on('git:changed', ({ rootPath }) => {
    if (rootPath === useStore.getState().rootPath) useStore.getState().noteGitChange('repository')
  })
  window.addEventListener('pagehide', flushSession)
  // Coming back to the window is when edits made elsewhere are most likely,
  // and the vault watch cannot see them in a folder the tree has closed.
  window.addEventListener('focus', () => useStore.getState().noteGitChange('worktree'))
  // Diagnostics arrive whenever a server has something to say, for whatever
  // file it pleases — including one in a background tab, which is why they
  // are routed by path rather than applied to whatever is on screen.
  on('lsp:diagnostics', (payload) => routeDiagnostics(payload))
  on('app:openPath', ({ path }) => void useStore.getState().openPaths([path]))
  on('app:openFolder', ({ path }) => void useStore.getState().openFolder(path))
  // MCP servers announce themselves as they connect, and main asks permission
  // through the same channel a tool call is waiting on.
  on('mcp:serverChanged', (status) => useStore.getState().onMcpServerChanged(status))
  on('mcp:ask', (request) => useStore.getState().onMcpAsk(request))
  on('mcp:activity', () => void useStore.getState().refreshMcpLog())
  // Where the click was, from the page itself: the request from main follows it,
  // knows nothing of what is under the pointer, and counts in unzoomed pixels.
  let clicked: { target: Element | null; x: number; y: number } | null = null
  window.addEventListener(
    'contextmenu',
    (e) => {
      const target = e.target instanceof Element ? e.target : null
      clicked = { target, x: e.clientX, y: e.clientY }
    },
    true
  )
  on('editor:contextMenu', (request) => {
    // The tab bar and file tree open their own menus on the DOM event; this
    // one is for everywhere else: the editor, and every other place with text.
    if ((document.activeElement as HTMLElement | null)?.closest('.tree-row, .tab')) return
    const { target, x, y } = clicked ?? { target: null, x: request.x, y: request.y }
    const place = menuPlaceAt(target)
    // On a label or an empty stretch of panel there is nothing to offer.
    if (place.kind === 'field' && !request.isEditable && !request.selectionText.trim()) return
    const run = (id: string): void => getRegistry()?.execute(id)
    openContextMenu(
      { clientX: x, clientY: y },
      buildEditorMenu(request, editorMenuActions(run, place), place)
    )
  })

  void useStore
    .getState()
    .loadSettings()
    .then(async () => {
      const { lastOpenedFolder, general, session } = useStore.getState().settings
      if (lastOpenedFolder && general.restoreLastFolder) {
        try {
          await useStore.getState().openFolder(lastOpenedFolder)
          // Reopen last session's tabs. Files deleted since are skipped by
          // openPaths, so a stale entry costs a warning, not a failure.
          if (session.openPaths.length > 0) {
            await useStore.getState().openPaths(session.openPaths)
            const active = Object.values(useStore.getState().buffers).find(
              (b) => b.filePath === session.activePath
            )
            if (active) useStore.getState().setActive(active.id)
          }
        } catch {
          useStore.getState().updateSettings({ lastOpenedFolder: null })
        }
      }
      // Last, and whatever happened above. An unsaved note belongs to the app
      // rather than to a vault, so it comes back even when no folder is
      // restored — and it is added after the remembered tabs so those keep the
      // positions they were left in.
      await useStore.getState().restoreUntitled()
      await openWhatTheLaunchAskedFor()
    })

  return registry
}

/**
 * The file a double-click or "Open With" launched the app for.
 *
 * After the restore above, not before it, and pulled rather than pushed. Main
 * has been holding this since before this renderer existed, because a push
 * would arrive before the subscriptions above are in place; and `openPaths`
 * shows the last file it opens, so a file delivered first would end up behind
 * whichever tab the session restore then reopened. It is the last thing that
 * happens, so it is the thing on screen.
 */
async function openWhatTheLaunchAskedFor(): Promise<void> {
  const { files, folders } = await invoke('app:takeOpenPaths', undefined)
  // A folder is a vault, and only the last one asked for can be the vault.
  const folder = folders.at(-1)
  if (folder) await useStore.getState().openFolder(folder)
  if (files.length > 0) await useStore.getState().openPaths(files)
}
