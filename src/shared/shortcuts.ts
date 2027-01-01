/**
 * The shortcut each command ships with, by command id.
 *
 * In one place because three things say them: the native menu, which is what
 * makes them work, the settings page that changes them, and the palette, which
 * is where anybody learns them. The palette knew only the ones somebody had
 * already changed, so it showed a shortcut to exactly the people who did not
 * need telling.
 */
export const DEFAULT_SHORTCUTS: Readonly<Record<string, string>> = {
  'file.new': 'CmdOrCtrl+N',
  'app.quickOpen': 'CmdOrCtrl+P',
  'app.commandPalette': 'CmdOrCtrl+Shift+P',
  'file.open': 'CmdOrCtrl+O',
  'workspace.openFolder': 'CmdOrCtrl+Shift+O',
  'file.openRecent': 'CmdOrCtrl+Shift+R',
  'file.save': 'CmdOrCtrl+S',
  'file.saveAs': 'CmdOrCtrl+Shift+S',
  'app.openSettings': 'CmdOrCtrl+,',
  'tab.close': 'CmdOrCtrl+W',
  'format.highlight': 'CmdOrCtrl+Shift+H',
  'note.extractSelection': 'CmdOrCtrl+Alt+N',
  'find.open': 'CmdOrCtrl+F',
  'find.replace': 'CmdOrCtrl+H',
  'view.toggleSidebar': 'CmdOrCtrl+B',
  'view.toggleTerminal': 'CmdOrCtrl+`',
  'view.modeEdit': 'CmdOrCtrl+Shift+1',
  'view.modeHybrid': 'CmdOrCtrl+Shift+2',
  'view.modeReading': 'CmdOrCtrl+Shift+3',
  'view.cycleViewMode': 'CmdOrCtrl+/',
  'view.toggleHtmlPreview': 'CmdOrCtrl+Shift+V',
  'view.toggleBacklinks': 'CmdOrCtrl+Shift+B',
  'view.toggleOutline': 'CmdOrCtrl+Shift+U',
  'view.toggleSearch': 'CmdOrCtrl+Shift+F',
  'ai.openChat': 'CmdOrCtrl+Shift+A',
  'view.toggleGraph': 'CmdOrCtrl+Shift+G',
  'view.toggleSplit': 'CmdOrCtrl+\\',
  'view.splitRight': 'CmdOrCtrl+Shift+\\',
  'view.widenPane': 'CmdOrCtrl+Alt+Right',
  'view.narrowPane': 'CmdOrCtrl+Alt+Left',
  'view.focusNextPane': 'CmdOrCtrl+Alt+\\',
  'view.workspaces': 'CmdOrCtrl+Alt+W',
  'view.zoomIn': 'CmdOrCtrl+Plus',
  'view.zoomOut': 'CmdOrCtrl+-',
  'view.zoomReset': 'CmdOrCtrl+0',
  'view.pageZoomIn': 'CmdOrCtrl+Shift+Plus',
  'view.pageZoomOut': 'CmdOrCtrl+Shift+-',
  'view.pageZoomReset': 'CmdOrCtrl+Shift+0',
  // The editor answers these itself, in code files, so the menu has none of them.
  'code.goToDefinition': 'F12',
  'code.goToImplementation': 'CmdOrCtrl+F12',
  'code.peekDefinition': 'Alt+F12',
  'code.peekReferences': 'Shift+F12',
  'code.findReferences': 'Shift+Alt+F12',
  'code.goBack': 'Ctrl+Alt+-'
}

/** The accelerator for a command: the user's own, or the one it ships with. */
export function shortcutFor(
  commandId: string,
  overrides: Readonly<Record<string, string>>
): string | undefined {
  return overrides[commandId] || DEFAULT_SHORTCUTS[commandId]
}

/** `CmdOrCtrl+Shift+P` as it is printed on a keyboard: `Ctrl+Shift+P`. */
export function formatShortcut(accelerator: string, mac = false): string {
  return accelerator
    .replace(/CmdOrCtrl|CommandOrControl/g, mac ? 'Cmd' : 'Ctrl')
    .replace(/Plus$/, '+')
}
