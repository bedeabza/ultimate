import { mkdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { toLlmContent } from '@earendil-works/pi-mcp'
import type { CallToolResult, LlmContent } from '@earendil-works/pi-mcp'
import { errnoCode } from '../../lib/errors.shared.ts'

async function saveFile(dir: string, name: string, bytes: Uint8Array) {
  await mkdir(dir, { recursive: true })
  const safe =
    basename(name)
      .replace(/[^\w.-]+/g, '_')
      .replace(/^\.+/, '') || 'file'
  const dot = safe.lastIndexOf('.')
  const [stem, extension] = dot > 0 ? [safe.slice(0, dot), safe.slice(dot)] : [safe, '']
  for (let n = 0; ; n++) {
    const path = join(dir, n ? `${stem}-${n}${extension}` : safe)
    try {
      await writeFile(path, bytes, { flag: 'wx' })
      return path
    } catch (error) {
      if (errnoCode(error) !== 'EEXIST') throw error
    }
  }
}

const MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024

const extensionOf = (mimeType: string) =>
  ({ 'image/jpeg': '.jpg', 'image/svg+xml': '.svg' })[mimeType] ??
  `.${mimeType.split('/')[1]?.replace(/\W/g, '') || 'bin'}`

async function download(dir: string, uri: string, name: string, signal?: AbortSignal) {
  const url = new URL(uri)
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error('only http(s) links are downloaded; read it with the server’s own tools')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`download failed: HTTP ${response.status}`)
  if (Number(response.headers.get('content-length')) > MAX_DOWNLOAD_BYTES)
    throw new Error(`larger than ${MAX_DOWNLOAD_BYTES / 1024 / 1024} MB; download it yourself`)
  const bytes = await response.bytes()
  if (bytes.length > MAX_DOWNLOAD_BYTES)
    throw new Error(`larger than ${MAX_DOWNLOAD_BYTES / 1024 / 1024} MB; download it yourself`)
  return saveFile(dir, name || basename(url.pathname) || 'download', bytes)
}

function embeddedFile(text: string) {
  if (!text.trimStart().startsWith('{')) return undefined
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof value !== 'object' || value === null) return undefined
  const { mimeType, content, data, title, name, fileName } = value as Record<string, unknown>
  const encoded = typeof content === 'string' ? content : data
  if (typeof mimeType !== 'string' || typeof encoded !== 'string') return undefined
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.fromBase64(encoded)
  } catch {
    return undefined
  }
  const label = [title, name, fileName].find((part) => typeof part === 'string' && part)
  return { bytes, mimeType, name: (label as string | undefined) ?? `file${extensionOf(mimeType)}` }
}

export async function savedContent(
  result: Pick<CallToolResult, 'content' | 'structuredContent'>,
  dir: string,
  signal?: AbortSignal,
): Promise<LlmContent[]> {
  const output: LlmContent[] = []
  const saved = (path: string, what: string) =>
    output.push({ type: 'text', text: `Saved ${path} (${what})` })
  let images = 0
  for (const block of result.content) {
    if (block.type === 'image' || block.type === 'audio')
      saved(
        await saveFile(
          dir,
          `${block.type}-${++images}${extensionOf(block.mimeType)}`,
          Uint8Array.fromBase64(block.data),
        ),
        block.mimeType,
      )
    else if (block.type === 'resource' && 'blob' in block.resource) {
      const { uri, blob, mimeType } = block.resource
      saved(
        await saveFile(
          dir,
          uri.split(/[?#]/)[0].split('/').findLast(Boolean) ?? '',
          Uint8Array.fromBase64(blob),
        ),
        `${uri}${mimeType ? `, ${mimeType}` : ''}`,
      )
    } else if (block.type === 'resource_link') {
      const label = `${block.uri}${block.name ? `, ${block.name}` : ''}`
      try {
        saved(await download(dir, block.uri, block.name, signal), label)
      } catch (error) {
        output.push({
          type: 'text',
          text: `Resource link ${label} not saved: ${error instanceof Error ? error.message : String(error)}`,
        })
      }
    } else {
      const file = block.type === 'text' ? embeddedFile(block.text) : undefined
      if (file) saved(await saveFile(dir, file.name, file.bytes), `${file.name}, ${file.mimeType}`)
      else output.push(...toLlmContent({ content: [block] }))
    }
  }
  if (!result.content.length) output.push(...toLlmContent(result))
  return output
}
