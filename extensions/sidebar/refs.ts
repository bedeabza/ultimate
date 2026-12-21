/** Sidebar in the browser: the project colours the user picked. Browser-safe. */
import { actionRef } from '../../shared/extension-api.ts'

/**
 * No arguments → `projectColors` from `~/.ultimate/settings.json`: a project name, lowercased with `-`, `_` and runs of
 * spaces as one space, to its palette colour (`orange`, `amber`, `green`, `teal`, `blue`, `violet`, `rose`, `slate`).
 * Entries naming no palette colour are left out.
 */
export const ColorsAction = actionRef<null, Record<string, string>>('sidebar', 'colors')
