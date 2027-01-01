import { pathToFileURL } from 'node:url'
import { net, protocol, type CustomScheme } from 'electron'
import { resolveUnderRoot } from '@core/preview-asset'

const APP_SCHEME = 'orrery-app'
const APP_HOST = 'app'

/** What the window loads, outside a dev run. */
export const APP_URL = `${APP_SCHEME}://${APP_HOST}/index.html`

/**
 * The interface's own files, on a scheme of their own.
 *
 * They were loaded from `file://`, and V8 keeps no compiled code for that:
 * every launch parsed and compiled the whole bundle again. `codeCache` is the
 * privilege that changes it, it exists only for custom schemes, and it does
 * nothing unless `standard` is set beside it.
 */
export const APP_SCHEMES: CustomScheme[] = [
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true }
  }
]

/**
 * After ready: serve the built renderer, and nothing beside it.
 *
 * `file://` let the page name any file on the disk that the policy allowed.
 * Here a request is a path inside `root` or it is a 404.
 */
export function handleAppProtocol(root: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const missing = new Response('Not found', { status: 404 })
    try {
      const url = new URL(request.url)
      if (url.host !== APP_HOST) return missing
      const relative = decodeURIComponent(url.pathname).replace(/^\//, '')
      const filePath = resolveUnderRoot(root, relative)
      return filePath ? await net.fetch(pathToFileURL(filePath).toString()) : missing
    } catch {
      return missing
    }
  })
}
