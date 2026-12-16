import { expect, it } from 'vitest'
import { renderSolid } from '../../../../test/web/solid-dom-setup.ts'
import { StageLabel } from '../../label.solid.tsx'

const stage = (status: string, type: string, returned: boolean) => ({
  issue: 'YAR-1085',
  status,
  type,
  returned,
  at: Date.now() - 3 * 60_000,
})

it('labels the stage quietly, amber after a QA kickback, green when ready, and says when it was read', () => {
  const view = renderSolid(() => (
    <>
      <StageLabel stage={stage('Code Review', 'started', false)} />
      <StageLabel stage={stage('In Progress', 'started', true)} />
      <StageLabel stage={stage('Ready for release', 'started', false)} />
    </>
  ))
  const [review, kickback, ready] = [...view.querySelectorAll<HTMLElement>('[data-issue-stage]')]
  expect(review.textContent).toBe('Code Review')
  expect(review.className).toContain('text-muted-foreground')
  expect(review.getAttribute('aria-label')).toBe('YAR-1085 in Linear: Code Review · read 3m ago')
  expect(kickback.className).toContain('text-amber-700')
  expect(kickback.getAttribute('aria-label')).toContain('back in this stage after a later one')
  expect(ready.className).toContain('text-success')
})
