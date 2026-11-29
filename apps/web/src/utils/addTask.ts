import type { CreateTask, DraftDuplicateOf, DraftTaskProposal, TaskParent } from '@devlog/shared'

import type { AddTaskDraft } from '@/types/draftTask'
import type { TaskFormResult, TaskFormValues } from '@/types/taskForm'

import { toTaskFormValues } from './draftTask'
import { EMPTY_TASK_FORM, toCreateTaskInput } from './taskForm'

const EMPTY_ADD_TASK_DRAFT: AddTaskDraft = {
  values: EMPTY_TASK_FORM,
  parent: null,
  duplicateOf: null,
}

const parentOf = (proposal: DraftTaskProposal): TaskParent | null =>
  proposal.decision === 'subtask' ? proposal.parent : null

const duplicateOf = (proposal: DraftTaskProposal): DraftDuplicateOf | null =>
  proposal.decision === 'duplicate' ? proposal.duplicateOf : null

const applyProposal = (proposal: DraftTaskProposal): AddTaskDraft => ({
  values: toTaskFormValues(proposal),
  parent: parentOf(proposal),
  duplicateOf: duplicateOf(proposal),
})

const makeTopLevel = (draft: AddTaskDraft): AddTaskDraft => ({ ...draft, parent: null })

const toNewTaskInput = (
  values: TaskFormValues,
  fixedParentId: number | undefined,
  draft: AddTaskDraft,
): TaskFormResult<CreateTask> => toCreateTaskInput(values, fixedParentId ?? draft.parent?.id)

export { applyProposal, EMPTY_ADD_TASK_DRAFT, makeTopLevel, toNewTaskInput }
