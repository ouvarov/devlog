import { describe, expect, it } from 'vitest'

import { CLARIFY_RESPONSE, SUBTASK_RESPONSE } from '@/fixtures/draftTaskResponse'
import type { DecomposeErrorView } from '@/types/decompose'
import type { DraftTaskState } from '@/types/draftTask'

import { IDLE_STATE, draftTaskReducer, getPhaseFocus } from './draftTaskState'

const START_REQUEST = { text: 'fix the thing' }
const STARTED_AT = 1000
const ERROR: DecomposeErrorView = {
  title: 'The agent did not finish',
  message: 'Step limit',
  trace: [],
  canRetry: true,
}

const runningState = (): DraftTaskState =>
  draftTaskReducer(IDLE_STATE, { type: 'started', request: START_REQUEST, startedAt: STARTED_AT })

const clarifyState = (): DraftTaskState =>
  draftTaskReducer(runningState(), { type: 'answered', response: CLARIFY_RESPONSE })

describe('draftTaskReducer', () => {
  it('starts a run from idle with the request and start time', () => {
    expect(runningState()).toEqual({
      phase: 'running',
      request: START_REQUEST,
      startedAt: STARTED_AT,
    })
  })

  it('marks the text in idle and clears the mark when the run starts', () => {
    const invalid = draftTaskReducer(IDLE_STATE, {
      type: 'text-invalid',
      error: 'This field is required',
    })

    expect(invalid).toEqual({ phase: 'idle', textError: 'This field is required' })
    expect(
      draftTaskReducer(invalid, { type: 'started', request: START_REQUEST, startedAt: 2 }).phase,
    ).toBe('running')
    expect(draftTaskReducer(runningState(), { type: 'text-invalid', error: 'x' }).phase).toBe(
      'running',
    )
  })

  it('moves to clarify and keeps the request so the answers go with the same text', () => {
    expect(clarifyState()).toEqual({
      phase: 'clarify',
      request: START_REQUEST,
      questions: CLARIFY_RESPONSE.kind === 'clarify' ? CLARIFY_RESPONSE.questions : [],
      run: { meta: CLARIFY_RESPONSE.meta, trace: CLARIFY_RESPONSE.trace },
      errors: null,
    })
  })

  it('shows answer errors only in clarify', () => {
    const errors = { answers: { 0: 'This field is required' }, message: 'Answer them' }

    expect(draftTaskReducer(clarifyState(), { type: 'answers-invalid', errors })).toMatchObject({
      phase: 'clarify',
      errors,
    })
    expect(draftTaskReducer(runningState(), { type: 'answers-invalid', errors }).phase).toBe(
      'running',
    )
  })

  it('moves to the proposal with the run details', () => {
    const state = draftTaskReducer(runningState(), {
      type: 'answered',
      response: SUBTASK_RESPONSE,
    })

    expect(state).toEqual({
      phase: 'proposal',
      request: START_REQUEST,
      proposal: SUBTASK_RESPONSE.kind === 'proposal' ? SUBTASK_RESPONSE.proposal : null,
      run: { meta: SUBTASK_RESPONSE.meta, trace: SUBTASK_RESPONSE.trace },
    })
  })

  it('keeps the failed request so Try again can resend it', () => {
    expect(draftTaskReducer(runningState(), { type: 'failed', error: ERROR })).toEqual({
      phase: 'error',
      error: ERROR,
      request: START_REQUEST,
    })
  })

  it('starts again from clarify and from an error, not while running or from a proposal', () => {
    const error = draftTaskReducer(runningState(), { type: 'failed', error: ERROR })
    const proposal = draftTaskReducer(runningState(), {
      type: 'answered',
      response: SUBTASK_RESPONSE,
    })
    const request = { text: 'fix the thing', skipClarification: true }

    for (const state of [clarifyState(), error]) {
      expect(draftTaskReducer(state, { type: 'started', request, startedAt: 2 }).phase).toBe(
        'running',
      )
    }
    for (const state of [runningState(), proposal]) {
      expect(draftTaskReducer(state, { type: 'started', request, startedAt: 2 })).toBe(state)
    }
  })

  it('ignores an answer that arrives after a reset', () => {
    expect(draftTaskReducer(IDLE_STATE, { type: 'answered', response: SUBTASK_RESPONSE })).toBe(
      IDLE_STATE,
    )
  })

  it('resets from any phase to idle', () => {
    expect(draftTaskReducer(clarifyState(), { type: 'reset' })).toBe(IDLE_STATE)
  })
})

describe('getPhaseFocus', () => {
  it('leaves focus alone in a clean idle form and moves it to a marked text', () => {
    expect(getPhaseFocus(IDLE_STATE)).toBe('none')
    expect(getPhaseFocus({ phase: 'idle', textError: 'This field is required' })).toBe('invalid')
  })

  it('moves focus to the marked answers, otherwise to the new phase', () => {
    const invalid = draftTaskReducer(clarifyState(), {
      type: 'answers-invalid',
      errors: { answers: { 1: 'This field is required' }, message: null },
    })

    expect(getPhaseFocus(invalid)).toBe('invalid')
    expect(getPhaseFocus(clarifyState())).toBe('phase')
    expect(getPhaseFocus(runningState())).toBe('phase')
  })
})
