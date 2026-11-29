import type {
  DraftDuplicateOf,
  DraftTaskProposal,
  DraftTaskRequest,
  DraftTaskResponse,
  TaskParent,
} from '@devlog/shared'

import type { AgentRun, ClarifyErrors, DecomposeErrorView } from '@/types/decompose'
import type { TaskFormValues } from '@/types/taskForm'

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

type AddTaskDraft = {
  values: TaskFormValues
  parent: TaskParent | null
  duplicateOf: DraftDuplicateOf | null
}

export type { AddTaskDraft, DraftTaskAction, DraftTaskPhase, DraftTaskState }
