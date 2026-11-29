import { tool } from 'ai'
import { z } from 'zod'

import {
  type Clarify,
  DRAFT_DECISIONS,
  type DraftTaskProposal,
  type TaskDetail,
  TaskIdSchema,
  type TaskParent,
  TaskPrioritySchema,
  TaskStatusSchema,
  type TaskView,
} from '@devlog/shared'

import type { TasksReader } from '../../tasks/tasks.reader.js'
import { type AgentToolkit, toolkitOf } from '../runtime/agent-toolkit.js'
import type { ClarifyMode } from '../runtime/clarify-mode.js'
import type { SubmitResult } from '../runtime/submit-result.js'
import { validateClarifyQuestions } from '../runtime/validate-clarify-questions.js'
import {
  SEARCH_TASKS_TOOL,
  type SearchRow,
  type ToolError,
  createSearchTasksTool,
} from '../tools/search-tasks.tool.js'
import { type SeenTask, relatedIdOf, validateDraftTask } from './validate-draft-task.js'

const GET_TASK_TOOL = 'get_task'
const ASK_CLARIFICATION_TOOL = 'ask_clarification'
const SUBMIT_DRAFT_TOOL = 'submit_draft'
const DRAFT_TASK_TOOL_NAMES = [
  SEARCH_TASKS_TOOL,
  GET_TASK_TOOL,
  ASK_CLARIFICATION_TOOL,
  SUBMIT_DRAFT_TOOL,
] as const

type TaskSummary = Pick<TaskView, 'id' | 'title' | 'status'>

type GetTaskOutput = Pick<
  TaskDetail,
  'id' | 'title' | 'description' | 'status' | 'priority' | 'parentId' | 'parent'
> & { subtasks: TaskSummary[] }

const GetTaskInputSchema = z.object({ id: TaskIdSchema.describe('Task id from search_tasks') })

const AskClarificationInputSchema = z.object({
  questions: z
    .array(z.string())
    .describe('1 to 3 short questions for the user, at most 300 characters each'),
})

const SubmitDraftInputSchema = z.object({
  decision: z
    .enum(DRAFT_DECISIONS)
    .describe(
      'new: a new top-level task; subtask: a part of an open top-level task; duplicate: an existing task already describes this work',
    ),
  title: z.string().describe('Short concrete title, at most 200 characters'),
  description: z.string().optional().describe('What done means, from the words of the user'),
  priority: TaskPrioritySchema.describe('Priority relative to the open tasks on the board'),
  status: TaskStatusSchema.optional().describe(
    'todo, unless the user said this work has started or is finished',
  ),
  priorityReason: z.string().describe('Why this priority, at most 300 characters'),
  reason: z.string().describe('Why this decision, at most 300 characters'),
  parentId: TaskIdSchema.optional().describe(
    'Only for decision subtask: id of the open top-level task',
  ),
  duplicateOfId: TaskIdSchema.optional().describe(
    'Only for decision duplicate: id of the existing task',
  ),
  assumptions: z
    .array(z.string())
    .describe('0 to 5 assumptions you made, at most 300 characters each'),
})

const toGetTaskOutput = (task: TaskDetail): GetTaskOutput => ({
  id: task.id,
  title: task.title,
  description: task.description,
  status: task.status,
  priority: task.priority,
  parentId: task.parentId,
  parent: task.parent,
  subtasks: task.subtasks.map(({ id, title, status }) => ({ id, title, status })),
})

const createDraftTaskToolkit = (tasksReader: TasksReader, mode: ClarifyMode): AgentToolkit => {
  const seenTasks = new Map<number, SeenTask>()
  let hasSearched = false

  const rememberTask = ({ id, title, status, parentId }: SearchRow): void => {
    seenTasks.set(id, { title, status, parentId })
  }

  const rememberParent = ({ id, title }: TaskParent): void => {
    if (!seenTasks.has(id)) seenTasks.set(id, { title })
  }

  const searchTasks = createSearchTasksTool(tasksReader, (rows) => {
    hasSearched = true
    rows.forEach(rememberTask)
  })

  const getTask = tool({
    description: 'Read one task with its description, parent and subtasks.',
    inputSchema: GetTaskInputSchema,
    execute: async ({ id }): Promise<GetTaskOutput | ToolError> => {
      const task = await tasksReader.findDetail(id)
      if (!task) return { error: `Task ${id} not found` }

      rememberTask(task)
      task.subtasks.forEach(rememberTask)
      if (task.parent) rememberParent(task.parent)
      return toGetTaskOutput(task)
    },
  })

  const askClarification = tool({
    description:
      'Ask the user 1 to 3 questions when the text is too vague to write a task title. Answers accepted: true, or accepted: false with errors to fix.',
    inputSchema: AskClarificationInputSchema,
    execute: (input): SubmitResult<Clarify> => validateClarifyQuestions(input),
  })

  const submitDraft = tool({
    description:
      'Submit the proposed task. Answers accepted: true, or accepted: false with errors to fix before you submit again.',
    inputSchema: SubmitDraftInputSchema,
    execute: async (draft): Promise<SubmitResult<DraftTaskProposal>> => {
      // Read before the first await: a search_tasks call in the same step must not count,
      // whichever database call finishes first.
      const hasSearchedBefore = hasSearched
      const seenTasksBefore = new Map(seenTasks)
      const relatedId = relatedIdOf(draft)
      const related = relatedId === undefined ? null : await tasksReader.findDetail(relatedId)
      return validateDraftTask(draft, {
        mode,
        hasSearched: hasSearchedBefore,
        related,
        seenTasks: seenTasksBefore,
      })
    },
  })

  if (mode !== 'may-ask') {
    return toolkitOf(
      {
        [SEARCH_TASKS_TOOL]: searchTasks,
        [GET_TASK_TOOL]: getTask,
        [SUBMIT_DRAFT_TOOL]: submitDraft,
      },
      [SUBMIT_DRAFT_TOOL],
    )
  }
  // A proposal wins over questions when one step does both: the user still reviews and edits
  // it in the form, while the questions would only cost another round trip.
  return toolkitOf(
    {
      [SEARCH_TASKS_TOOL]: searchTasks,
      [GET_TASK_TOOL]: getTask,
      [ASK_CLARIFICATION_TOOL]: askClarification,
      [SUBMIT_DRAFT_TOOL]: submitDraft,
    },
    [SUBMIT_DRAFT_TOOL, ASK_CLARIFICATION_TOOL],
  )
}

export { ASK_CLARIFICATION_TOOL, createDraftTaskToolkit, DRAFT_TASK_TOOL_NAMES, SUBMIT_DRAFT_TOOL }
