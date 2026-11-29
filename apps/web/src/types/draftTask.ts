import type { DraftTaskProposal, DraftTaskRequest, DraftTaskResponse } from '@devlog/shared'

import type { AgentRun, ClarifyErrors, DecomposeErrorView } from '@/types/decompose'

type DraftTaskState =
  | { phase: 'idle'; textError: string | null }
  | { phase: 'running'; request: DraftTaskRequest; startedAt: number }
  | {
      phase: 'clarify'
      request: DraftTaskRequest
      questions: string[]
      run: AgentRun
      errors: ClarifyErrors | null
    }
  | { phase: 'proposal'; request: DraftTaskRequest; proposal: DraftTaskProposal; run: AgentRun }
  | { phase: 'error'; error: DecomposeErrorView; request: DraftTaskRequest }

type DraftTaskPhase = DraftTaskState['phase']

type DraftTaskAction =
  | { type: 'text-invalid'; error: string }
  | { type: 'started'; request: DraftTaskRequest; startedAt: number }
  | { type: 'answered'; response: DraftTaskResponse }
  | { type: 'answers-invalid'; errors: ClarifyErrors }
  | { type: 'failed'; error: DecomposeErrorView }
  | { type: 'reset' }

export type { DraftTaskAction, DraftTaskPhase, DraftTaskState }
