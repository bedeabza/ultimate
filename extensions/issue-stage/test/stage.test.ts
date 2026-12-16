import { expect, it } from 'vitest'
import { babysatIssue, stageOf, toneOf } from '../stage.shared.ts'

const babysit = (name: string, subscribers: (number | string)[]) => ({ name, subscribers })

it('finds the issue of the Babysit automation that wakes a conversation, not its title', () => {
  const automations = [
    babysit('Security scan (hourly)', ['@security']),
    babysit('Babysit YAR-1085', [717]),
    babysit('Babysit YAR-1086', ['@watcher']),
    babysit('Babysit later', [800]),
  ]
  const standing = { watcher: 565 }
  expect(babysatIssue(automations, standing, 717)).toBe('YAR-1085')
  expect(babysatIssue(automations, standing, 565)).toBe('YAR-1086')
  expect(babysatIssue(automations, standing, 800)).toBeUndefined()
  expect(babysatIssue(automations, standing, 42)).toBeUndefined()
})

const linear = (status: string, statusType: string, history: string[]) =>
  JSON.stringify({ status, statusType, stateHistory: history.map((name) => ({ state: { name } })) })

it('reads the stage from a Linear issue and marks one that came back from QA', () => {
  const kickback = stageOf(
    'YAR-1085',
    linear('In Progress', 'started', ['In Progress', 'Code Review', 'Testing', 'In Progress']),
    1,
  )
  expect(kickback).toEqual({
    issue: 'YAR-1085',
    status: 'In Progress',
    type: 'started',
    returned: true,
    at: 1,
  })
  expect(toneOf(kickback)).toBe('returned')
  const retest = stageOf(
    'YAR-1085',
    linear('Testing', 'started', [
      'In Progress',
      'Code Review',
      'Testing',
      'In Progress',
      'Testing',
    ]),
    1,
  )
  expect(retest.returned).toBe(false)
  const review = stageOf(
    'YAR-1086',
    linear('Code Review', 'started', ['In Progress', 'Code Review']),
    1,
  )
  expect(review.returned).toBe(false)
  expect(toneOf(review)).toBe('quiet')
  expect(
    toneOf(stageOf('X-1', linear('Ready for release', 'started', ['Ready for release']), 1)),
  ).toBe('done')
  expect(toneOf(stageOf('X-1', linear('Merged to master', 'completed', []), 1))).toBe('done')
  expect(() => stageOf('X-1', '{"title":"no status"}', 1)).toThrow(
    'Linear returned no status for X-1',
  )
})
