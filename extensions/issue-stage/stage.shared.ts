import type { IssueStage, Tone } from './types.shared.ts'

const BABYSIT = /^Babysit ([A-Z][A-Z0-9]*-\d+)$/
const ISSUE = /^[A-Z][A-Z0-9]*-\d+$/

export const isIssueId = (value: unknown): value is string =>
  typeof value === 'string' && ISSUE.test(value)

export function babysatIssue(
  automations: readonly {
    name: string
    subscribers: readonly (number | string)[]
  }[],
  standing: Readonly<Record<string, number>> | null | undefined,
  conversation: number,
) {
  const wakes = (subscriber: number | string) =>
    (typeof subscriber === 'number' ? subscriber : standing?.[subscriber.replace(/^@/, '')]) ===
    conversation
  for (const automation of automations) {
    const issue = BABYSIT.exec(automation.name)?.[1]
    if (issue && automation.subscribers.some(wakes)) return issue
  }
  return undefined
}

type LinearIssue = {
  status?: unknown
  statusType?: unknown
  stateHistory?: { state?: { name?: unknown } }[]
}

export function stageOf(issue: string, json: string, at: number): IssueStage {
  const read = JSON.parse(json) as LinearIssue
  if (typeof read.status !== 'string' || typeof read.statusType !== 'string')
    throw new Error(`Linear returned no status for ${issue}`)
  const names = (read.stateHistory ?? []).map((entry) => entry.state?.name)
  const first = (name: unknown) => names.indexOf(name)
  const previous = names.at(-2)
  return {
    issue,
    status: read.status,
    type: read.statusType,
    returned: previous !== undefined && first(previous) > first(read.status),
    at,
  }
}

export function toneOf(stage: Pick<IssueStage, 'status' | 'type' | 'returned'>): Tone {
  if (stage.type === 'completed' || /^ready\b/i.test(stage.status)) return 'done'
  return stage.returned ? 'returned' : 'quiet'
}
