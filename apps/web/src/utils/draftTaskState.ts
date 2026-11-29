import type { DraftTaskRequest, DraftTaskResponse } from '@devlog/shared'

import type { DraftTaskAction, DraftTaskPhase, DraftTaskState } from '@/types/draftTask'
import type { PhaseFocus } from '@/utils/decomposeFocus'

const IDLE_STATE: DraftTaskState = { phase: 'idle', textError: null }

const PHASE_LABELS = {
  idle: 'Describe the task',
  running: 'The assistant is running',
  clarify: 'Questions from the assistant',
  proposal: 'Suggested task',
  error: 'The run failed',
} satisfies Record<DraftTaskPhase, string>

const toAnsweredState = (
  request: DraftTaskRequest,
  response: DraftTaskResponse,
): DraftTaskState => {
  const run = { meta: response.meta, trace: response.trace }
  if (response.kind === 'clarify') {
    return { phase: 'clarify', request, questions: response.questions, run, errors: null }
  }
  return { phase: 'proposal', request, proposal: response.proposal, run }
}

const isStartable = ({ phase }: DraftTaskState): boolean =>
  phase === 'idle' || phase === 'clarify' || phase === 'error'

const draftTaskReducer = (state: DraftTaskState, action: DraftTaskAction): DraftTaskState => {
  switch (action.type) {
    case 'reset':
      return IDLE_STATE
    case 'text-invalid':
      if (state.phase !== 'idle') return state
      return { phase: 'idle', textError: action.error }
    case 'started':
      if (!isStartable(state)) return state
      return { phase: 'running', request: action.request, startedAt: action.startedAt }
    case 'answered':
      if (state.phase !== 'running') return state
      return toAnsweredState(state.request, action.response)
    case 'answers-invalid':
      if (state.phase !== 'clarify') return state
      return { ...state, errors: action.errors }
    case 'failed':
      if (state.phase !== 'running') return state
      return { phase: 'error', error: action.error, request: state.request }
  }
}

const getPhaseFocus = (state: DraftTaskState): PhaseFocus => {
  if (state.phase === 'idle') return state.textError ? 'invalid' : 'none'
  if (state.phase === 'clarify' && state.errors) return 'invalid'
  return 'phase'
}

export { draftTaskReducer, getPhaseFocus, IDLE_STATE, PHASE_LABELS }
