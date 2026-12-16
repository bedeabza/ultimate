import type { ConversationId } from '@earendil-works/pi-durable'
import { createMemo, Show } from 'solid-js'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.solid.tsx'
import { cn, formatAgo, keepLast, ROOT, useAction, useDocOf, useNow } from '@/sdk/solid'
import { useAutomations } from '../automations/ui.solid.tsx'
import { StandingDoc } from '../subagents/refs.ts'
import { StageAction } from './refs.ts'
import { babysatIssue, toneOf } from './stage.shared.ts'
import type { IssueStage, Tone } from './types.shared.ts'

const REFRESH = 5 * 60_000
const tones: Record<Tone, string> = {
  returned: 'text-amber-700 dark:text-amber-300',
  done: 'text-success',
  quiet: 'text-muted-foreground',
}

export function BabysatStage(props: { conversation: ConversationId }) {
  const automations = useAutomations()
  const standing = useDocOf(() => ROOT, StandingDoc)
  const issue = createMemo(() =>
    babysatIssue(automations.data() ?? [], standing(), props.conversation),
  )
  const lastFire = () =>
    automations.data()?.find((a) => a.name === `Babysit ${issue()}`)?.lastFireAt
  return <Show when={issue()}>{(id) => <StageRead issue={id()} lastFire={lastFire()} />}</Show>
}

function StageRead(props: { issue: string; lastFire: number | undefined }) {
  const stage = useAction(StageAction, () => ({ issue: props.issue }), {
    conversation: ROOT,
    every: REFRESH,
    on: () => props.lastFire,
    onError: keepLast,
  })
  return <Show when={stage.data()}>{(read) => <StageLabel stage={read()} />}</Show>
}

export function StageLabel(props: { stage: IssueStage }) {
  const now = useNow(60_000)
  const detail = () =>
    [
      `${props.stage.issue} in Linear: ${props.stage.status}`,
      props.stage.returned ? 'back in this stage after a later one' : undefined,
      `read ${formatAgo(props.stage.at, now(), { ago: true })}`,
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={detail()}
        class={cn(
          'max-w-[35%] shrink-0 truncate rounded bg-muted/70 px-1.5 font-sans',
          tones[toneOf(props.stage)],
        )}
        data-issue-stage={props.stage.status}
        render={(trigger) => <span {...trigger} />}
      >
        {props.stage.status}
      </TooltipTrigger>
      <TooltipContent side="right">{detail()}</TooltipContent>
    </Tooltip>
  )
}
