import { int, lit, union } from '@earendil-works/pi-schema'
import type { ConversationId, EntryId, EntryRecord, Tx } from '@earendil-works/pi-durable'
import { imagesOf, turnImageEntries } from '../../lib/entries.ts'
import { imageMimeTypes, maxImages, maxImageBytes } from '../../shared/protocol.ts'

/**
 * Which images to forward: `latest`, every entry with images in the sender's current turn (its input and the tool
 * results since, such as several screenshots), or an entry's id.
 */
export type ImagesRef = 'latest' | number
export const SCAN_PAGE = 200

/**
 * Resolve `ref` against conversation `from`'s visible history to the entries holding the images, oldest first, checking
 * the limits. `latest` takes the turn's newest entries up to `maxImages` images.
 */
export async function resolveImages(tx: Tx, from: ConversationId, ref: ImagesRef) {
  let found: EntryRecord[]
  if (ref === 'latest') found = await turnImageEntries(tx, from)
  else {
    if (!Number.isInteger(ref) || ref < 1)
      throw new Error('images must be "latest" or the id of an entry with images')
    const entry = (
      await tx.scanEntries(
        {
          conversationId: from,
          minEntryId: ref as EntryId,
          maxEntryId: ref as EntryId,
        },
        1,
      )
    ).items[0]
    if (!entry) throw new Error(`images: entry ${ref} is not in this conversation`)
    if (!imagesOf(entry).length) throw new Error(`images: entry ${entry.id} has no images`)
    found = [entry]
  }
  const taken: EntryRecord[] = []
  let count = 0
  let refused: string | undefined
  for (const entry of found) {
    const images = imagesOf(entry)
    // An entry that cannot go is left out of `latest` (a large image read earlier in the turn), not the whole message.
    if (
      images.some(
        (image) =>
          !imageMimeTypes.includes(image.mimeType) ||
          Buffer.byteLength(image.data, 'base64') > maxImageBytes,
      )
    ) {
      refused ??= `images: entry ${entry.id} has an unsupported image or one over 2 MiB`
      continue
    }
    if (count + images.length > maxImages) {
      refused ??= `images: entry ${entry.id} has ${images.length} images; at most ${maxImages} go along`
      break
    }
    taken.push(entry)
    count += images.length
  }
  if (!taken.length) throw new Error(refused)
  return { entries: taken.map((entry) => entry.id).toReversed(), count }
}

/** What a sent message's images say in the tool result: how many went, and the turn's image entries left behind. */
export function imagesSent(count: number, left: number[]) {
  const sent = ` with ${count} image${count === 1 ? '' : 's'}`
  return left.length
    ? `${sent}; entries ${left.join(', ')} of this turn did not go (at most ${maxImages} images, each a PNG, JPEG, GIF or WebP of at most 2 MiB)`
    : sent
}

export const imagesParameter = union([lit('latest'), int({ minimum: 1 })], {
  description: `Forward images from your conversation: "latest" for all of this turn's (your current input and the tool results since, such as several screenshots; it fails when there are none), or an entry id for older ones. At most ${maxImages} go along; the result says how many went.`,
})
