/** MCP in the browser: each configured server's connection state, and the action that connects one again. Browser-safe. */
import { actionRef } from '../../shared/extension-api.ts'

/** One server from `mcpServers` in user or project settings, as the `mcp` tool sees it now. */
export type McpServerStatus = {
  name: string
  /** Which settings file it comes from; a project entry replaces a user one of the same name. */
  source: 'user' | 'project'
  transport: 'stdio' | 'http'
  /** `signin`: an HTTP server that answered 401 and has no usable OAuth tokens; `SignInAction` signs in. */
  state: 'connecting' | 'connected' | 'failed' | 'signin'
  /** How many tools it offers, once connected. */
  tools?: number
  error?: string
  /** The `${NAME}` secret its last connect could not find, until it connects again. */
  missing?: string
  /** When the next attempt runs (ms), while it is failed. */
  retryAt?: number
}

/** No arguments → every configured server's state, in settings order. */
export const StatusAction = actionRef<null, McpServerStatus[]>('mcp', 'status')
/** `{ name }` → connects that server again now, and returns every server's state once it is connected or failed. */
export const ReconnectAction = actionRef<{ name: string }, McpServerStatus[]>('mcp', 'reconnect')
/**
 * `{ name }` → starts that server's OAuth sign-in and returns the page to open in a browser on this machine, or null
 * when the stored tokens refreshed. The loopback callback finishes it and the server connects; tokens are stored in
 * `~/.ultimate/mcp/oauth/<name>.json` (mode 0600).
 */
export const SignInAction = actionRef<{ name: string }, { authorizationUrl: string | null }>(
  'mcp',
  'signIn',
)
