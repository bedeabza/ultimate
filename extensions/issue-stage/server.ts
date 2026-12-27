import { implementAction } from '../../lib/actions.ts'
import { McpApi } from '../mcp/api.ts'
import { StageAction } from './refs.ts'
import { isIssueId, stageOf } from './stage.shared.ts'

export default { name: 'issue-stage' }

export const pollActions = ['stage']
export const actions = {
  stage: implementAction(StageAction, async (args, { host, signal }) => {
    const issue = (args as { issue?: unknown } | null)?.issue
    if (!isIssueId(issue)) throw new Error('issue must be a Linear id such as ABC-12')
    const mcp = host.want(McpApi)
    if (!mcp) throw new Error('issue-stage reads Linear through the mcp extension, which is off')
    const result = await mcp.call(
      { server: 'linear', tool: 'get_issue', args: { id: issue } },
      signal,
    )
    const text = result.output
      .flatMap((part) => (part.type === 'text' ? [part.text] : []))
      .join('\n')
    if (result.isError) throw new Error(`Linear get_issue ${issue} failed: ${text}`)
    return stageOf(issue, text, Date.now())
  }),
}
