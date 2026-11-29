import type { StatusUpdateAction, StatusUpdatePhase, StatusUpdateState } from '@/types/statusUpdate'
import type { PhaseFocus } from '@/utils/decomposeFocus'

const IDLE_STATE: StatusUpdateState = { phase: 'idle' }

const PHASE_LABELS = {
  idle: 'Before the run',
  running: 'The agent is running',
  update: 'Status update',
  error: 'The run failed',
} satisfies Record<StatusUpdatePhase, string>

const isStartable = ({ phase }: StatusUpdateState): boolean =>
  phase === 'idle' || phase === 'update' || phase === 'error'

const statusUpdateReducer = (
  state: StatusUpdateState,
  action: StatusUpdateAction,
): StatusUpdateState => {
  switch (action.type) {
    case 'reset':
      return IDLE_STATE
    case 'started':
      if (!isStartable(state)) return state
      return { phase: 'running', request: action.request, startedAt: action.startedAt }
    case 'answered':
      if (state.phase !== 'running') return state
      return {
        phase: 'update',
        request: state.request,
        update: action.response.update,
        run: { meta: action.response.meta, trace: action.response.trace },
      }
    case 'failed':
      if (state.phase !== 'running') return state
      return { phase: 'error', error: action.error, request: state.request }
  }
}

const getPhaseFocus = ({ phase }: StatusUpdateState): PhaseFocus =>
  phase === 'idle' ? 'none' : 'phase'

export { getPhaseFocus, IDLE_STATE, PHASE_LABELS, statusUpdateReducer }
