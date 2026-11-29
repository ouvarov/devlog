import { describe, expect, it } from 'vitest'

import { DONE_RESPONSE, ON_TRACK_RESPONSE } from '@/fixtures/statusUpdateResponse'
import type { DecomposeErrorView } from '@/types/decompose'
import type { StatusUpdateState } from '@/types/statusUpdate'

import { IDLE_STATE, getPhaseFocus, statusUpdateReducer } from './statusUpdateState'

const REQUEST = { taskId: 7 }
const STARTED_AT = 1000
const ERROR: DecomposeErrorView = {
  title: 'The agent did not finish',
  message: 'Step limit',
  trace: [],
  canRetry: true,
}

const start = (state: StatusUpdateState, startedAt = STARTED_AT): StatusUpdateState =>
  statusUpdateReducer(state, { type: 'started', request: REQUEST, startedAt })

const updateState = (): StatusUpdateState =>
  statusUpdateReducer(start(IDLE_STATE), { type: 'answered', response: ON_TRACK_RESPONSE })

const errorState = (): StatusUpdateState =>
  statusUpdateReducer(start(IDLE_STATE), { type: 'failed', error: ERROR })

describe('statusUpdateReducer', () => {
  it('starts a run from idle with the request and start time', () => {
    expect(start(IDLE_STATE)).toEqual({
      phase: 'running',
      request: REQUEST,
      startedAt: STARTED_AT,
    })
  })

  it('shows the update with the run details', () => {
    expect(updateState()).toEqual({
      phase: 'update',
      request: REQUEST,
      update: ON_TRACK_RESPONSE.update,
      run: { meta: ON_TRACK_RESPONSE.meta, trace: ON_TRACK_RESPONSE.trace },
    })
  })

  it('keeps the failed request so Try again can resend it', () => {
    expect(errorState()).toEqual({ phase: 'error', error: ERROR, request: REQUEST })
  })

  it('runs again from an update and from an error, not while a run is in progress', () => {
    expect(start(updateState(), 2)).toMatchObject({ phase: 'running', startedAt: 2 })
    expect(start(errorState(), 2)).toMatchObject({ phase: 'running', startedAt: 2 })

    const running = start(IDLE_STATE)
    expect(start(running, 2)).toBe(running)
  })

  it('ignores an answer or a failure that arrives when no run is in progress', () => {
    expect(statusUpdateReducer(IDLE_STATE, { type: 'answered', response: DONE_RESPONSE })).toBe(
      IDLE_STATE,
    )
    const update = updateState()
    expect(statusUpdateReducer(update, { type: 'failed', error: ERROR })).toBe(update)
  })

  it('goes back to idle on reset from any phase', () => {
    for (const state of [start(IDLE_STATE), updateState(), errorState()]) {
      expect(statusUpdateReducer(state, { type: 'reset' })).toBe(IDLE_STATE)
    }
  })
})

describe('getPhaseFocus', () => {
  it('leaves focus alone before the run and moves it to every later phase', () => {
    expect(getPhaseFocus(IDLE_STATE)).toBe('none')
    expect(getPhaseFocus(start(IDLE_STATE))).toBe('phase')
    expect(getPhaseFocus(updateState())).toBe('phase')
    expect(getPhaseFocus(errorState())).toBe('phase')
  })
})
