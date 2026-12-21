import { defineExtension } from '@earendil-works/pi-durable'
import { implementAction } from '../../lib/actions.ts'
import { readSettings, userSettingsPath } from '../../lib/settings.ts'
import type { ExtensionAction } from '../../server/actions.ts'
import { PROJECT_PALETTE, projectKey } from './colour.shared.ts'
import { ColorsAction } from './refs.ts'

export const reloadOnSettings = true

const palette = Object.keys(PROJECT_PALETTE).join(', ')

export const actions: Record<string, ExtensionAction> = {
  colors: implementAction(ColorsAction, async (_args, { host }) => {
    const chosen = (await readSettings(userSettingsPath(host.userHome))).projectColors ?? {}
    if (typeof chosen !== 'object' || Array.isArray(chosen) || chosen === null)
      throw new Error('"projectColors" in ~/.ultimate/settings.json must be an object')
    return Object.fromEntries(
      Object.entries(chosen).flatMap(([project, colour]) => {
        const name = typeof colour === 'string' ? colour.trim().toLowerCase() : ''
        if (Object.hasOwn(PROJECT_PALETTE, name)) return [[projectKey(project), name]]
        host.notice(
          `projectColors: ${JSON.stringify(colour)} for ${project} is not a palette colour, so it keeps its own. Use one of ${palette}.`,
        )
        return []
      }),
    )
  }),
}

export default defineExtension({ name: 'sidebar' })
