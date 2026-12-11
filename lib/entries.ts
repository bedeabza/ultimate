import type { ConversationId, EntryRecord, Tx } from '@earendil-works/pi-durable'

/** Pi inputs and harness-marked typed inputs count; user-role writes are context, not requests. */
export const isInput = (entry: EntryRecord) => entry.kind === 'pi.user' || entry.input === true

/** The images an entry carries in its user or tool-result messages: a pasted input, a screenshot, forwarded images. */
export function imagesOf(entry: EntryRecord | undefined) {
  return (entry?.model ?? []).flatMap((message) =>
    (message.role === 'user' || message.role === 'toolResult') &&
    typeof message.content !== 'string'
      ? message.content.flatMap((block) =>
          block.type === 'image'
            ? [{ type: 'image' as const, data: block.data, mimeType: block.mimeType }]
            : [],
        )
      : [],
  )
}

/**
 * The entries a message's forwarded images are in, oldest first. Messages and deliveries stored before `latest` took
 * the whole turn (ctp #283759, 11 Dec 2026) name one `entry`; they age out of the message log and its delivery tasks.
 */
export const imageEntries = <Id extends number>(
  images: { entries: Id[]; count: number } | { entry: Id; count: number },
) => ('entries' in images ? images.entries : [images.entry])

/**
 * `images: "latest"`: every entry with images in this turn, the conversation's newest input and the tool results after
 * it, newest first. Never an older turn's: an image-less request must not carry an unrelated screenshot from earlier.
 */
export async function turnImageEntries(tx: Tx, conversationId: ConversationId) {
  const found: EntryRecord[] = []
  let cursor: Parameters<Tx['scanEntries']>[2]
  scan: do {
    const page = await tx.scanEntries({ conversationId }, 200, cursor)
    for (const entry of page.items) {
      if (imagesOf(entry).length) found.push(entry)
      if (isInput(entry)) break scan
    }
    cursor = page.next
  } while (cursor !== undefined)
  if (!found.length)
    throw new Error(
      'images: "latest" found no images in this turn (your current input and the tool results since); pass an entry id to forward an older one',
    )
  return found
}
