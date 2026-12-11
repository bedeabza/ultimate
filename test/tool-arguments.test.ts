import { createAssistantMessageEventStream } from '@earendil-works/pi-ai'
import type { AssistantMessage, AssistantMessageEvent } from '@earendil-works/pi-ai'
import { createModels } from '@earendil-works/pi-ai/models'
import {
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
} from '@earendil-works/pi-ai/providers/faux'
import { isRetryableAssistantError } from '@earendil-works/pi-ai/utils/retry'
import { createRegistry, Harness, MemoryStorage } from '@earendil-works/pi-durable'
import { afterEach, expect, it, vi } from 'vitest'
import { context } from '../server/harness.ts'
import {
  guardStream,
  guardToolArguments,
  MAX_WHITESPACE_RUN,
  STALL_MS,
} from '../server/tool-arguments.ts'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const close of cleanups.splice(0)) await close()
})

/** A provider stream of one tool call whose arguments arrive as `deltas`, and the signal it was opened with. */
function source(deltas: string[]) {
  const opened: { signal?: AbortSignal } = {}
  const pushed: AssistantMessageEvent[] = []
  const call = fauxToolCall('write', {}, { id: 'call' })
  const message = fauxAssistantMessage([call], { stopReason: 'toolUse' })
  const open = (signal: AbortSignal) => {
    opened.signal = signal
    const stream = createAssistantMessageEventStream()
    const partial: AssistantMessage = { ...message, content: [{ ...call, arguments: {} }] }
    const events: AssistantMessageEvent[] = [
      { type: 'start', partial },
      { type: 'toolcall_start', contentIndex: 0, partial },
      ...deltas.map((delta) => ({
        type: 'toolcall_delta' as const,
        contentIndex: 0,
        delta,
        partial,
      })),
      { type: 'toolcall_end', contentIndex: 0, toolCall: call, partial },
      { type: 'done', reason: 'toolUse', message },
    ]
    for (const event of events) {
      pushed.push(event)
      stream.push(event)
    }
    return stream
  }
  return { open, opened, pushed, message }
}

const model = { api: 'faux', provider: 'faux', id: 'faux-1' }

async function drain(stream: ReturnType<typeof guardStream>) {
  const events: AssistantMessageEvent[] = []
  for await (const event of stream) events.push(event)
  return { events, result: await stream.result() }
}

it('ends a tool call whose arguments gain a long whitespace run with a retryable error', async () => {
  const spaces = ' '.repeat(MAX_WHITESPACE_RUN / 2)
  const fake = source(['{"schedule":"in 30m","} 、】【 retry.', spaces, spaces, spaces, '"}'])
  const { events, result } = await drain(guardStream(fake.open, model))
  expect(events.map((event) => event.type)).toEqual([
    'start',
    'toolcall_start',
    'toolcall_delta',
    'toolcall_delta',
    'toolcall_delta',
    'error',
  ])
  expect(fake.opened.signal?.aborted).toBe(true)
  expect(result.stopReason).toBe('error')
  expect(result.errorMessage).toBe(
    `Aborted degenerate tool-call arguments: write arguments contain more than ${MAX_WHITESPACE_RUN} whitespace characters in a row; you can retry your request`,
  )
  expect(isRetryableAssistantError(result)).toBe(true)
})

it('passes a normal tool call and a large legitimate write through untouched', async () => {
  const file = `export function line() {\n${'  return 1\n'.repeat(20000)}}\n`
  const indented = `${' '.repeat(MAX_WHITESPACE_RUN)}x`
  for (const args of [{ command: 'pnpm test' }, { path: 'big.ts', content: file + indented }]) {
    const json = JSON.stringify(args)
    const deltas = json.match(/[\s\S]{1,7}/g) ?? []
    const fake = source(deltas)
    const { events, result } = await drain(guardStream(fake.open, model))
    expect(events).toEqual(fake.pushed)
    expect(result).toBe(fake.message)
    expect(fake.opened.signal?.aborted).toBe(false)
  }
})

it('settles when the source ends by its result alone', async () => {
  const { message } = source([])
  const stream = guardStream(() => {
    const silent = createAssistantMessageEventStream()
    silent.end(message)
    return silent
  }, model)
  expect(await drain(stream)).toEqual({ events: [], result: message })
})

it('aborts a stream that sends nothing for STALL_MS with a retryable error (ctp #289385: calls hung for an hour)', async () => {
  vi.useFakeTimers()
  cleanups.push(async () => void vi.useRealTimers())
  const { message } = source([])
  const opened: { signal?: AbortSignal } = {}
  const silent = createAssistantMessageEventStream()
  const anthropic = { ...model, api: 'anthropic-messages' }
  const stream = guardStream((signal) => {
    opened.signal = signal
    return silent
  }, anthropic)
  silent.push({ type: 'start', partial: message })
  await vi.advanceTimersByTimeAsync(STALL_MS - 1)
  // Content keeps the call alive: the clock restarts with each event.
  silent.push({ type: 'text_start', contentIndex: 0, partial: message })
  await vi.advanceTimersByTimeAsync(STALL_MS - 1)
  expect(opened.signal?.aborted).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(opened.signal?.aborted).toBe(true)
  const { events, result } = await drain(stream)
  expect(events.map((event) => event.type)).toEqual(['start', 'text_start', 'error'])
  expect(isRetryableAssistantError(result)).toBe(true)
  // Other APIs may think silently for longer: no clock.
  const other = guardStream(() => createAssistantMessageEventStream(), model)
  await vi.advanceTimersByTimeAsync(STALL_MS * 2)
  expect(await Promise.race([other.result(), Promise.resolve('open')])).toBe('open')
})

it('ends with an error when the source fails', async () => {
  const failing = createAssistantMessageEventStream()
  failing[Symbol.asyncIterator] = async function* () {
    yield* []
    throw new Error('socket closed')
  }
  const { events, result } = await drain(guardStream(() => failing, model))
  expect(events.map((event) => event.type)).toEqual(['error'])
  expect(result).toMatchObject({
    stopReason: 'error',
    errorMessage: 'Model stream failed: Error: socket closed',
    provider: 'faux',
    model: 'faux-1',
  })
})

it('lets the generation retry a degenerate response and answer', async () => {
  const faux = fauxProvider()
  const collection = createModels()
  collection.setProvider(faux.provider)
  const models = guardToolArguments(collection)
  faux.setResponses([
    fauxAssistantMessage([fauxToolCall('automation', { schedule: `in 30m${' '.repeat(8000)}` })], {
      stopReason: 'toolUse',
    }),
    fauxAssistantMessage('Scheduled.'),
  ])
  const storage = new MemoryStorage()
  storage.close = async () => {}
  const settings = { retry: { baseDelayMs: 0 } }
  const harness = await Harness.open(
    storage,
    { models, registry: createRegistry(), settings },
    context,
  )
  cleanups.push(() => harness.close(context))
  const root = await harness.root(context, {
    agent: { model: { provider: 'faux', modelId: 'faux-1' } },
  })
  const submitted = await root.submit({ type: 'input', content: 'Schedule it.' }, context)
  expect((await submitted.wait(context)).status).toBe('done')
  const answers = (await root.context(context)).entries.flatMap((entry) =>
    entry.kind === 'pi.assistant' ? (entry.model as AssistantMessage[]) : [],
  )
  expect(answers.map(({ stopReason, errorMessage }) => ({ stopReason, errorMessage }))).toEqual([
    {
      stopReason: 'error',
      errorMessage: expect.stringContaining('Aborted degenerate tool-call arguments: automation'),
    },
    { stopReason: 'stop', errorMessage: undefined },
  ])
  expect(faux.state.callCount).toBe(2)
})
