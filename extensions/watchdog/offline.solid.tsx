import { WifiOff } from '@lucide/solid'
import { formatAgo } from '../../lib/format.shared.ts'
import { Button } from '@/components/ui/button.solid.tsx'
import { renderEntry, switchConversation } from '@/sdk/solid'
import { ConversationRef } from '../conversations/ui.solid.tsx'
import { OfflineEntry } from './entries.shared.ts'

export const Offline = renderEntry(OfflineEntry, (props) => {
  const offline = () => props.entry.data
  return (
    <section class="min-w-0 rounded-md border border-border bg-muted/20">
      <header class="flex flex-wrap items-center gap-2 px-3 py-2 font-mono text-[0.6875rem] text-muted-foreground">
        <WifiOff class="size-3.5" />
        <Button
          aria-label={`Open waiting conversation #${offline().conversation}`}
          class="min-w-0 shrink text-[0.6875rem] font-normal text-foreground hover:underline"
          onClick={() => switchConversation(offline().conversation)}
          size={null}
          variant={null}
        >
          <ConversationRef id={offline().conversation} title={offline().title} />
        </Button>
        <span>
          waiting for {offline().host} since {formatAgo(offline().since, Date.now(), { ago: true })}
        </span>
      </header>
      <p class="px-3 pb-3 text-[0.8125rem] leading-relaxed text-muted-foreground">
        The network has been unreachable for two hours while this Mac was awake. The run resumes by
        itself once {offline().host} answers; nothing to do unless that host is gone.
      </p>
    </section>
  )
})
