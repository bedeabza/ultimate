import { createHash } from 'node:crypto'
import type { Message } from '@earendil-works/pi-ai'
import { DEFAULT_IMAGE_LIMITS, type ImageProcessor } from '@earendil-works/pi-durable/tools'

const requestImageLimits = { ...DEFAULT_IMAGE_LIMITS, maxWidth: 1600, maxHeight: 1600 }

export type FittedImages = Map<string, { data: string; mimeType: string } | undefined>

export async function fitImages(
  messages: readonly Message[],
  processor: ImageProcessor,
  cache: FittedImages,
) {
  let changed = false
  const fitted = await Promise.all(
    messages.map(async (message) => {
      if (message.role === 'assistant' || typeof message.content === 'string') return message
      if (!message.content.some((block) => block.type === 'image')) return message
      const content = await Promise.all(
        message.content.map(async (block) => {
          if (block.type !== 'image') return block
          const key = createHash('sha256').update(block.data).digest('base64')
          if (!cache.has(key)) {
            const prepared = await processor.prepare(
              Uint8Array.fromBase64(block.data),
              block.mimeType,
              requestImageLimits,
            )
            if (cache.size >= 1000) cache.delete(cache.keys().next().value!)
            cache.set(key, prepared && { data: prepared.data, mimeType: prepared.mimeType })
          }
          const prepared = cache.get(key)
          if (prepared?.data === block.data && prepared.mimeType === block.mimeType) return block
          changed = true
          return prepared
            ? { type: 'image' as const, ...prepared }
            : {
                type: 'text' as const,
                text: '[Image omitted: it could not be fitted to the image size limit.]',
              }
        }),
      )
      return { ...message, content } as Message
    }),
  )
  return changed ? fitted : undefined
}
