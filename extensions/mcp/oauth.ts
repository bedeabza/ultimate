import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  completeMcpSignIn,
  createMcpAuthProvider,
  listenForLoopbackSignIn,
  McpRefreshLockBusyError,
  McpSignInCancelledError,
  OAuthError,
  OAuthRegistrationError,
  startMcpSignIn,
  waitForLoopbackSignIn,
} from '@earendil-works/pi-mcp/oauth'
import type {
  McpAuthProvider,
  McpOAuthServerStore,
  McpOAuthSettings,
  McpOAuthState,
  OAuthChallenge,
} from '@earendil-works/pi-mcp/oauth'
import { readJson, writeJson } from '../../lib/json-file.ts'
import { acquireLock } from '../../lib/lock.ts'

const CLIENT_NAME = 'Ultimate'
const REFRESH_LOCK_WAIT_MS = 25_000

export function credentialStore(
  userHome: string,
  server: string,
  serverUrl: string,
): McpOAuthServerStore {
  const file = join(userHome, '.ultimate/mcp/oauth', `${server}.json`)
  const boundUrl = String(new URL(serverUrl))
  return {
    async load() {
      const state = await readJson<McpOAuthState | undefined>(file, undefined)
      return state?.serverUrl === boundUrl ? state : undefined
    },
    save: (state) => writeJson(file, state, { mode: 0o600 }),
    async withRefreshLock(fn) {
      await mkdir(dirname(file), { recursive: true, mode: 0o700 })
      const lock = await acquireLock(
        `${file}.lock`,
        { pid: process.pid },
        REFRESH_LOCK_WAIT_MS,
      ).catch((error: unknown) => {
        if (error instanceof Error && error.message.startsWith('Ultimate core already owns'))
          throw new McpRefreshLockBusyError()
        throw error
      })
      try {
        return await fn()
      } finally {
        await lock.close()
      }
    },
  }
}

export function authProvider(
  store: McpOAuthServerStore,
  serverUrl: string,
  settings: McpOAuthSettings,
  onChallenge: (challenge: OAuthChallenge) => void,
): McpAuthProvider {
  return createMcpAuthProvider({
    serverUrl,
    store,
    settings: () => settings,
    clientName: CLIENT_NAME,
    onChallenge,
  })
}

export const signInFailure = (error: unknown) =>
  error instanceof OAuthError
    ? `the authorization server refused it (${error.code})`
    : error instanceof OAuthRegistrationError
      ? `client registration failed (HTTP ${error.status})`
      : error instanceof McpSignInCancelledError
        ? 'cancelled'
        : error instanceof Error
          ? error.name
          : 'unknown error'

export async function signIn(options: {
  store: McpOAuthServerStore
  serverUrl: string
  settings: McpOAuthSettings
  challenge?: OAuthChallenge
  signal: AbortSignal
}): Promise<{ authorizationUrl: string; done: Promise<void> } | undefined> {
  const { store, serverUrl, settings, challenge, signal } = options
  const { callback, redirectUrl } = await listenForLoopbackSignIn({ serverUrl, store, settings })
  const common = {
    serverUrl,
    store,
    settings,
    redirectUrl,
    challenge,
    signal,
    clientName: CLIENT_NAME,
  }
  try {
    const authorization = await startMcpSignIn(common)
    if (authorization.kind === 'authorized') {
      await callback.close()
      return undefined
    }
    const done = waitForLoopbackSignIn({ callback, authorization, signal })
      .then((response) => completeMcpSignIn({ ...common, authorization, response }))
      .finally(() => callback.close())
    return { authorizationUrl: authorization.authorizationUrl, done }
  } catch (error) {
    await callback.close()
    throw error
  }
}
