import {
  type DraftDecision,
  type DraftTaskBase,
  DraftTaskBaseSchema,
  type DraftTaskProposal,
  type TaskDetail,
  type TaskPriority,
  type TaskStatus,
} from '@devlog/shared'

import type { ClarifyMode } from '../runtime/clarify-mode.js'
import { formatIssue } from '../runtime/format-issue.js'
import { normalizeTitle } from '../runtime/normalize-title.js'
import type { SubmitResult } from '../runtime/submit-result.js'

const DEFAULT_DRAFT_STATUS: TaskStatus = 'todo'

type DraftTaskInput = {
  decision: DraftDecision
  title: string
  description?: string
  priority: TaskPriority
  status?: TaskStatus
  priorityReason: string
  reason: string
  parentId?: number
  duplicateOfId?: number
  assumptions: string[]
}

type SeenTask = Pick<TaskDetail, 'title'> & Partial<Pick<TaskDetail, 'status' | 'parentId'>>

type DraftTaskContext = {
  mode: ClarifyMode
  hasSearched: boolean
  related: TaskDetail | null
  seenTasks: ReadonlyMap<number, SeenTask>
}

const SEARCH_FIRST_ERROR = 'Call search_tasks with key words from the text before you submit'
const NO_ASSUMPTION_ERROR = 'The user asked for no questions: list at least one assumption you made'

const notSeenError = (id: number): string =>
  `Task ${id} was not returned by search_tasks or get_task in this run: look it up with search_tasks or get_task first`

const relatedIdOf = (input: DraftTaskInput): number | undefined => {
  if (input.decision === 'subtask') return input.parentId
  if (input.decision === 'duplicate') return input.duplicateOfId
  return undefined
}

const idErrors = (input: DraftTaskInput): string[] => {
  const errors: string[] = []
  if (input.decision === 'subtask' && input.parentId === undefined) {
    errors.push('Decision subtask needs parentId')
  }
  if (input.decision === 'duplicate' && input.duplicateOfId === undefined) {
    errors.push('Decision duplicate needs duplicateOfId')
  }
  if (input.decision !== 'subtask' && input.parentId !== undefined) {
    errors.push('parentId is only for decision subtask')
  }
  if (input.decision !== 'duplicate' && input.duplicateOfId !== undefined) {
    errors.push('duplicateOfId is only for decision duplicate')
  }
  return errors
}

const toBase = (input: DraftTaskInput): Record<keyof DraftTaskBase, unknown> => ({
  title: input.title,
  description: input.description,
  priority: input.priority,
  status: input.status ?? DEFAULT_DRAFT_STATUS,
  priorityReason: input.priorityReason,
  reason: input.reason,
  assumptions: input.assumptions,
})

const parentErrors = (parentId: number, parent: TaskDetail | null, title: string): string[] => {
  if (!parent) return [`Task ${parentId} does not exist`]
  if (parent.parentId !== null) {
    return [
      `Task ${parentId} is a subtask and cannot get subtasks: use its parent ${parent.parentId} or decision new`,
    ]
  }
  if (parent.status === 'done') return [`Task ${parentId} is done and cannot get new subtasks`]

  const sameTitleSubtask = parent.subtasks.find(
    (subtask) => normalizeTitle(subtask.title) === normalizeTitle(title),
  )
  if (!sameTitleSubtask) return []
  return [
    `Task ${parentId} already has subtask ${sameTitleSubtask.id} with this title: use decision duplicate with duplicateOfId ${sameTitleSubtask.id}`,
  ]
}

const sameTitleErrors = (title: string, seenTasks: ReadonlyMap<number, SeenTask>): string[] => {
  const normalizedTitle = normalizeTitle(title)
  return [...seenTasks]
    .filter(([, task]) => normalizeTitle(task.title) === normalizedTitle)
    .map(([id]) => `Task ${id} has the same title: use decision duplicate or change the title`)
}

const assumptionErrors = (base: DraftTaskBase, mode: ClarifyMode): string[] =>
  mode === 'skip-questions' && base.assumptions.length === 0 ? [NO_ASSUMPTION_ERROR] : []

const toProposal = (
  decision: DraftDecision,
  base: DraftTaskBase,
  related: TaskDetail | null,
): DraftTaskProposal | undefined => {
  if (decision === 'new') return { ...base, decision }
  if (!related) return undefined
  if (decision === 'subtask') {
    return { ...base, decision, parent: { id: related.id, title: related.title } }
  }
  return {
    ...base,
    decision,
    duplicateOf: { id: related.id, title: related.title, status: related.status },
  }
}

const decisionErrors = (
  input: DraftTaskInput,
  base: DraftTaskBase,
  context: DraftTaskContext,
): string[] => {
  if (input.decision === 'new') return sameTitleErrors(base.title, context.seenTasks)
  const relatedId = relatedIdOf(input)
  if (relatedId === undefined) return []
  if (!context.seenTasks.has(relatedId)) return [notSeenError(relatedId)]
  if (input.decision === 'subtask') return parentErrors(relatedId, context.related, base.title)
  return context.related ? [] : [`Task ${relatedId} does not exist`]
}

const validateDraftTask = (
  input: DraftTaskInput,
  context: DraftTaskContext,
): SubmitResult<DraftTaskProposal> => {
  const parsed = DraftTaskBaseSchema.safeParse(toBase(input))
  const shapeErrors = [
    ...idErrors(input),
    ...(parsed.success ? [] : parsed.error.issues.map(formatIssue)),
  ]
  if (!parsed.success || shapeErrors.length > 0) return { accepted: false, errors: shapeErrors }
  if (!context.hasSearched) return { accepted: false, errors: [SEARCH_FIRST_ERROR] }

  const base = parsed.data
  const errors = [...decisionErrors(input, base, context), ...assumptionErrors(base, context.mode)]
  const proposal = toProposal(input.decision, base, context.related)
  if (errors.length > 0 || !proposal) return { accepted: false, errors }

  return { accepted: true, value: proposal }
}

export { relatedIdOf, validateDraftTask }
export type { DraftTaskContext, DraftTaskInput, SeenTask }
