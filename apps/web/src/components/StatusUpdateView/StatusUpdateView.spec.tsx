import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { StatusUpdateResponse } from '@devlog/shared'

import {
  BLOCKED_RESPONSE,
  DONE_RESPONSE,
  ON_TRACK_RESPONSE,
  SUBTASK_RESPONSE,
  UKRAINIAN_RESPONSE,
} from '@/fixtures/statusUpdateResponse'
import type { StatusUpdateState } from '@/types/statusUpdate'
import { IDLE_STATE, statusUpdateReducer } from '@/utils/statusUpdateState'

import { StatusUpdateView } from './StatusUpdateView'

const MAX_STEPS = 6
const NEW_TAB_LINK = /<a(?=[^>]*target="_blank")(?=[^>]*rel="noopener noreferrer")[^>]*>/

const renderState = (state: StatusUpdateState, isNotConfigured = false) =>
  renderToStaticMarkup(
    <StatusUpdateView
      state={state}
      maxSteps={MAX_STEPS}
      elapsedSeconds={3}
      isNotConfigured={isNotConfigured}
      onStart={() => {}}
      onRetry={() => {}}
      onClose={() => {}}
    />,
  )

const running = statusUpdateReducer(IDLE_STATE, {
  type: 'started',
  request: { taskId: 7 },
  startedAt: 1,
})

const answered = (response: StatusUpdateResponse) =>
  statusUpdateReducer(running, { type: 'answered', response })

const taskLink = (id: number, title: string) =>
  new RegExp(`<a[^>]*href="/tasks/${id}"[^>]*>#${id} ${title}</a>`)

describe('StatusUpdateView', () => {
  it('says what the agent does and offers Write update', () => {
    const markup = renderState(IDLE_STATE)

    expect(markup).toContain('writes a short update for Slack. Nothing in the task changes.')
    expect(markup).toMatch(/<button[^>]*>Cancel<\/button>/)
    expect(markup).toMatch(/<button type="button" class="[^"]*primary[^"]*">Write update<\/button>/)
    expect(markup).not.toContain('tabindex="-1"')
  })

  it('disables Write update with a hint when no LLM is configured', () => {
    const markup = renderState(IDLE_STATE, true)
    const hintId = /<p id="([^"]+)"[^>]*>Set an LLM key or LLM_PROVIDER=mock/.exec(markup)?.[1]

    expect(hintId).toBeDefined()
    expect(markup).toMatch(
      new RegExp(`<button[^>]*disabled=""[^>]*aria-describedby="${hintId}"[^>]*>Write update`),
    )
  })

  it('announces the run in the live region and offers Cancel', () => {
    const markup = renderState(running)

    expect(markup).toMatch(/role="status"[^>]*>Running the agent, up to 6 steps…<\/p>/)
    expect(markup).toMatch(/<button[^>]*>Cancel<\/button>/)
    expect(markup).toMatch(/role="group"[^>]*aria-label="The agent is running"/)
  })

  it('shows the tone, its reason and the raw Slack message in a labelled read-only field', () => {
    const markup = renderState(answered(ON_TRACK_RESPONSE))
    const messageId = /<label for="([^"]+)"[^>]*>Message<\/label>/.exec(markup)?.[1]

    expect(markup).toMatch(/class="[^"]*info[^"]*">On track<\/span>/)
    expect(markup).toContain(
      'Task is actively progressing with one subtask done and the next one queued up.',
    )
    expect(messageId).toBeDefined()
    expect(markup).toMatch(
      new RegExp(`<textarea[^>]*id="${messageId}"[^>]*rows="8"[^>]*readOnly=""[^>]*>\\*Migrate`),
    )
    expect(markup).toMatch(/<p[^>]*aria-live="polite"[^>]*><span><\/span><\/p>/)
    expect(markup).not.toMatch(/<textarea[^>]*aria-describedby/)
  })

  it('shows what the update is based on with links that open in a new tab', () => {
    const markup = renderState(answered(ON_TRACK_RESPONSE))

    expect(markup).toContain('Based on')
    expect(markup).toMatch(/Task status<\/dt><dd[^>]*><span[^>]*>In progress<\/span>/)
    expect(markup).toContain('1/2 done')
    expect(markup).toContain('1 day ago')
    expect(markup).not.toContain('Stale')
    expect(markup).not.toContain('Parent')
    expect(markup).toMatch(taskLink(13, 'Copy existing avatars to the bucket'))
    expect(markup).toMatch(taskLink(14, 'Switch the upload endpoint to signed URLs'))
    expect(markup).toMatch(/signed URLs<\/a> <span[^>]*>To do<\/span>/)
    expect(markup.match(new RegExp(NEW_TAB_LINK, 'g'))).toHaveLength(2)
    expect(markup).not.toContain('Blockers')
  })

  it('offers Close, Run again and Copy, with focus on Copy', () => {
    const markup = renderState(answered(ON_TRACK_RESPONSE))

    expect(markup).toMatch(/<button[^>]*>Close<\/button><button[^>]*>Run again<\/button>/)
    expect(markup).toMatch(/<button[^>]*data-phase-focus="true"[^>]*primary[^>]*>Copy<\/button>/)
    expect(markup).toContain('Show trace (2 steps)')
    expect(markup).toContain('gemini-3.5-flash-lite')
  })

  it('shows a blocker with its text, task link and status', () => {
    const markup = renderState(answered(BLOCKED_RESPONSE))

    expect(markup).toMatch(/class="[^"]*danger[^"]*">Blocked<\/span>/)
    expect(markup).toContain('Blockers')
    expect(markup).toContain(
      '• Blocked: Waiting for the CI pipeline for the monorepo, cannot ship without CI checks (#1 Set up CI pipeline for the monorepo)</textarea>',
    )
    expect(markup).toMatch(taskLink(1, 'Set up CI pipeline for the monorepo'))
    expect(markup).toMatch(/monorepo<\/a> <span[^>]*>In progress<\/span>/)
    expect(markup).toContain('Today')
    expect(markup).toContain('None')
  })

  it('links a subtask to its parent and marks a stale task', () => {
    const markup = renderState(answered(SUBTASK_RESPONSE))

    expect(markup).toMatch(/class="[^"]*warning[^"]*">At risk<\/span>/)
    expect(markup).toMatch(
      /Parent<\/dt><dd[^>]*><a[^>]*href="\/tasks\/7"[^>]*>#7 Migrate user avatars/,
    )
    expect(markup).toMatch(/11 days ago <span[^>]*>Stale<\/span>/)
    expect(markup).toContain('Show trace (4 steps)')
  })

  it('shows a done task as done', () => {
    const markup = renderState(answered(DONE_RESPONSE))

    expect(markup).toMatch(/class="[^"]*success[^"]*">Done<\/span>/)
    expect(markup).toMatch(taskLink(10, 'Upgrade Node to 24 on staging'))
    expect(markup).not.toMatch(/<dt[^>]*>Next<\/dt>/)
  })

  it('shows a Ukrainian update as written', () => {
    const markup = renderState(answered(UKRAINIAN_RESPONSE))

    expect(markup).toContain('Завдання застаріло та не оновлювалося останні 7 днів.')
    expect(markup).toContain('*Розібратися з повільними запитами в дашборді* — Під загрозою')
    expect(markup).toContain('• Далі: Розібратися з повільними запитами в дашборді')
  })

  it('renders model text as text, not markup', () => {
    const markup = renderState(
      answered({
        ...ON_TRACK_RESPONSE,
        update: {
          ...ON_TRACK_RESPONSE.update,
          toneReason: '<img src=x onerror=alert(1)>',
          message: '<script>alert(1)</script>',
        },
      }),
    )

    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(markup).toContain('&lt;script&gt;')
    expect(markup).not.toContain('<img')
    expect(markup).not.toContain('<script')
  })

  it('shows a failed run with its trace and Try again', () => {
    const markup = renderState({
      phase: 'error',
      request: { taskId: 7 },
      error: {
        title: 'The agent did not finish',
        message: 'Step limit reached',
        trace: ON_TRACK_RESPONSE.trace.slice(0, 1),
        canRetry: true,
      },
    })

    expect(markup).toMatch(/role="alert"/)
    expect(markup).toContain('Step limit reached')
    expect(markup).toContain('Show trace (1 step)')
    expect(markup).toMatch(/<button[^>]*data-phase-focus="true"[^>]*>Try again/)
  })
})
