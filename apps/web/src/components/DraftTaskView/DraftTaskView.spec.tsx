import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import type { DraftTaskResponse } from '@devlog/shared'

import {
  CLARIFY_RESPONSE,
  DUPLICATE_RESPONSE,
  EMPTY_SEARCH_STEP,
  NEW_RESPONSE,
  SUBTASK_RESPONSE,
  UKRAINIAN_RESPONSE,
} from '@/fixtures/draftTaskResponse'
import type { DraftTaskState } from '@/types/draftTask'
import { IDLE_STATE, draftTaskReducer } from '@/utils/draftTaskState'

import { DraftTaskView } from './DraftTaskView'

const MAX_STEPS = 6

const renderState = (state: DraftTaskState, isNotConfigured = false) =>
  renderToStaticMarkup(
    <DraftTaskView
      state={state}
      maxSteps={MAX_STEPS}
      elapsedSeconds={3}
      isNotConfigured={isNotConfigured}
      onStart={() => {}}
      onAnswer={() => {}}
      onSkipQuestions={() => {}}
      onRetry={() => {}}
      onApply={() => {}}
      onBack={() => {}}
    />,
  )

const running = draftTaskReducer(IDLE_STATE, {
  type: 'started',
  request: { text: 'fix the thing' },
  startedAt: 1,
})

const NEW_TAB_LINK = /<a(?=[^>]*target="_blank")(?=[^>]*rel="noopener noreferrer")[^>]*>/

const answered = (response: DraftTaskResponse) =>
  draftTaskReducer(running, { type: 'answered', response })

describe('DraftTaskView', () => {
  it('asks for the text with a length limit, the no-questions option and Suggest', () => {
    const markup = renderState(IDLE_STATE)

    expect(markup).toMatch(/<textarea[^>]*maxLength="2000"/)
    expect(markup).toContain('Don&#x27;t ask questions')
    expect(markup).toContain('Back to the form')
    expect(markup).toMatch(/<button type="submit"[^>]*>Suggest<\/button>/)
    expect(markup).not.toContain('tabindex="-1"')
  })

  it('disables Suggest with a hint when no LLM is configured', () => {
    const markup = renderState(IDLE_STATE, true)

    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Suggest<\/button>/)
    expect(markup).toContain('Set an LLM key or LLM_PROVIDER=mock to run agents.')
  })

  it('marks an empty text', () => {
    const markup = renderState({ phase: 'idle', textError: 'This field is required' })

    expect(markup).toMatch(/<textarea[^>]*aria-invalid="true"/)
    expect(markup).toContain('This field is required')
  })

  it('announces the run in the live region and offers to go back while it keeps running', () => {
    const markup = renderState(running)

    expect(markup).toMatch(/role="status"[^>]*>Running the agent, up to 6 steps…<\/p>/)
    expect(markup).toMatch(/<button[^>]*>Back to the form<\/button>/)
    expect(markup).not.toContain('Cancel')
  })

  it('shows the questions with the assistant note and the run details', () => {
    const markup = renderState(answered(CLARIFY_RESPONSE))

    expect(markup).toContain('The assistant needs a few answers before it can suggest the task.')
    expect(markup.match(/<textarea[^>]*required=""/g)).toHaveLength(2)
    expect(markup).toContain('Skip questions')
    expect(markup).toContain('Show trace (1 step)')
    expect(markup).toMatch(/role="group"[^>]*aria-label="Questions from the assistant"/)
  })

  it('shows a new task with its reasons, badges, assumptions and Use this', () => {
    const markup = renderState(answered(NEW_RESPONSE))

    expect(markup).toContain('New task')
    expect(markup).toContain('Fix password reset email delivery for Outlook addresses')
    expect(markup).toContain('No existing tasks match password reset email delivery')
    expect(markup).toContain('Users cannot reset passwords for Outlook accounts')
    expect(markup).toContain('The SMTP server configuration')
    expect(markup).toMatch(/>To do<\/span>/)
    expect(markup).toMatch(/>High<\/span>/)
    expect(markup).toMatch(/<button[^>]*>Use this<\/button>/)
    expect(markup).not.toContain('Use as new task')
    expect(markup).toContain('gemini-3.5-flash-lite')
  })

  it('links a subtask to its parent in a new tab, so the form is not lost', () => {
    const markup = renderState(answered(SUBTASK_RESPONSE))

    expect(markup).toMatch(
      /Subtask of <a[^>]*href="\/tasks\/7"[^>]*>#7 Migrate user avatars to object storage<\/a>/,
    )
    expect(markup).toMatch(NEW_TAB_LINK)
    expect(markup).toContain('Use this')
  })

  it('offers Open task in place and Use as new task for a duplicate, with its status', () => {
    const markup = renderState(answered(DUPLICATE_RESPONSE))

    expect(markup).toMatch(/Looks like a duplicate of <a[^>]*href="\/tasks\/2"[^>]*>#2 Fix flaky/)
    expect(markup).toMatch(/<a[^>]*href="\/tasks\/2"[^>]*>Open task<\/a>/)
    expect(markup.match(new RegExp(NEW_TAB_LINK, 'g'))).toHaveLength(1)
    expect(markup).not.toMatch(/target="_blank"[^>]*>Open task/)
    expect(markup).toMatch(/<button[^>]*>Use as new task<\/button>/)
    expect(markup).not.toContain('Use this')
  })

  it('shows a Ukrainian proposal as written', () => {
    expect(renderState(answered(UKRAINIAN_RESPONSE))).toContain(
      'Додати експорт задач у CSV для звітів менеджера',
    )
  })

  it('renders model text as text, not markup', () => {
    if (NEW_RESPONSE.kind !== 'proposal') throw new Error('Expected a proposal')
    const markup = renderState(
      answered({
        ...NEW_RESPONSE,
        proposal: { ...NEW_RESPONSE.proposal, title: '<img src=x onerror=alert(1)>' },
      }),
    )

    expect(markup).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(markup).not.toContain('<img')
  })

  it('shows a failed run with its trace and Try again', () => {
    const markup = renderState({
      phase: 'error',
      request: { text: 'fix the thing' },
      error: {
        title: 'The agent did not finish',
        message: 'Step limit reached',
        trace: [EMPTY_SEARCH_STEP],
        canRetry: true,
      },
    })

    expect(markup).toMatch(/role="alert"/)
    expect(markup).toContain('Step limit reached')
    expect(markup).toContain('Show trace (1 step)')
    expect(markup).toMatch(/<button[^>]*data-phase-focus="true"[^>]*>Try again/)
  })
})
