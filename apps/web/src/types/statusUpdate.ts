import type { StatusUpdate, StatusUpdateRequest, StatusUpdateResponse } from '@devlog/shared'

import type { AgentRun, DecomposeErrorView } from '@/types/decompose'

type StatusUpdateState =
  | { phase: 'idle' }
  | { phase: 'running'; request: StatusUpdateRequest; startedAt: number }
  | { phase: 'update'; request: StatusUpdateRequest; update: StatusUpdate; run: AgentRun }
  | { phase: 'error'; error: DecomposeErrorView; request: StatusUpdateRequest }

type StatusUpdatePhase = StatusUpdateState['phase']

type StatusUpdateAction =
  | { type: 'started'; request: StatusUpdateRequest; startedAt: number }
  | { type: 'answered'; response: StatusUpdateResponse }
  | { type: 'failed'; error: DecomposeErrorView }
  | { type: 'reset' }

type CopyState = 'idle' | 'copied' | 'failed'

export type { CopyState, StatusUpdateAction, StatusUpdatePhase, StatusUpdateState }
