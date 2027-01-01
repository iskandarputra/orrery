/**
 * The MCP library, loaded by the first thing that needs it.
 *
 * Imported at the top of the two services, it cost every launch about 50ms and
 * 15MB before the window existed, for people with no server configured and the
 * host switched off. Nothing here is needed until a connection is made in
 * either direction.
 */
async function loadClient() {
  const [client, stdio, http, types] = await Promise.all([
    import('@modelcontextprotocol/sdk/client/index.js'),
    import('@modelcontextprotocol/sdk/client/stdio.js'),
    import('@modelcontextprotocol/sdk/client/streamableHttp.js'),
    import('@modelcontextprotocol/sdk/types.js')
  ])
  return { ...client, ...stdio, ...http, types }
}

async function loadHost() {
  const [server, http, types] = await Promise.all([
    import('@modelcontextprotocol/sdk/server/index.js'),
    import('@modelcontextprotocol/sdk/server/streamableHttp.js'),
    import('@modelcontextprotocol/sdk/types.js')
  ])
  return { ...server, ...http, types }
}

export type McpClientSdk = Awaited<ReturnType<typeof loadClient>>
export type McpHostSdk = Awaited<ReturnType<typeof loadHost>>

// Modules are cached by the loader, so asking again costs a few promises.
export const mcpClientSdk = loadClient
export const mcpHostSdk = loadHost
