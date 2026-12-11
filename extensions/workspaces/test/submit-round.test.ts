import { expect, it } from 'vitest'
import { committingInRound } from '../server.ts'

const call = (id: string, name: string, args: object) => ({
  type: 'toolCall',
  id,
  name,
  arguments: args,
})

it('refuses a submit whose round also runs git commit (ctp #289385: three dirty-worktree refusals)', () => {
  const submit = call('s', 'workspace', { action: 'submit', divergence: 'None' })
  expect(
    committingInRound(
      [
        { type: 'text' },
        call('b', 'bash', { command: 'git add -A && git -C /tmp/w commit -m "Fix"' }),
        submit,
      ],
      's',
    ),
  ).toEqual(['bash'])
  expect(
    committingInRound([call('b', 'bash', { command: 'git status --short' }), submit], 's'),
  ).toEqual([])
  // Another round's response: not this submit's.
  expect(committingInRound([call('b', 'bash', { command: 'git commit -m x' })], 's')).toBe(
    undefined,
  )
})
