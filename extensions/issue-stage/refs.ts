/** Issue stage in the browser: the action that reads a Linear issue's workflow state. Browser-safe. */
import { actionRef } from '../../shared/extension-api.ts'
import type { IssueStage } from './types.shared.ts'
export type { IssueStage } from './types.shared.ts'

/** `{ issue }` (a Linear id such as `ABC-12`) → its workflow state now, read through the `linear` MCP server. */
export const StageAction = actionRef<{ issue: string }, IssueStage>('issue-stage', 'stage')
