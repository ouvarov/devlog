import { tool } from 'ai'
import { z } from 'zod'

import {
  type DecomposeClarify,
  type DecomposeProposal,
  type TaskDetail,
  TaskPrioritySchema,
  TaskStatusSchema,
} from '@devlog/shared'

import type { TasksReader } from '../../tasks/tasks.reader.js'
import { type AgentToolkit, toolkitOf } from '../runtime/agent-toolkit.js'
import type { ClarifyMode } from '../runtime/clarify-mode.js'
import type { SubmitResult } from '../runtime/submit-result.js'
import { validateClarifyQuestions } from '../runtime/validate-clarify-questions.js'
import { SEARCH_TASKS_TOOL, createSearchTasksTool } from '../tools/search-tasks.tool.js'
import { validateSubtasksProposal } from './validate-subtasks-proposal.js'

const ASK_CLARIFICATION_TOOL = 'ask_clarification'
const SUBMIT_SUBTASKS_TOOL = 'submit_subtasks'
const DECOMPOSE_TOOL_NAMES = [
  SEARCH_TASKS_TOOL,
  ASK_CLARIFICATION_TOOL,
  SUBMIT_SUBTASKS_TOOL,
] as const

type DecomposeToolkit = AgentToolkit

const AskClarificationInputSchema = z.object({
  questions: z
    .array(z.string())
    .describe('1 to 3 short questions for the user, at most 300 characters each'),
})

const SubmitSubtasksInputSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string().describe('Short concrete title, at most 200 characters'),
        description: z.string().optional().describe('What done means for this subtask'),
        priority: TaskPrioritySchema.optional().describe('Defaults to the priority of the task'),
        status: TaskStatusSchema.optional().describe(
          'todo, unless the user said this work has started or is finished',
        ),
      }),
    )
    .describe('3 to 8 subtasks, in the order they should be done'),
  assumptions: z
    .array(z.string())
    .describe('0 to 5 assumptions you made, at most 300 characters each'),
})

const createDecomposeToolkit = (
  tasksReader: TasksReader,
  task: TaskDetail,
  mode: ClarifyMode,
): DecomposeToolkit => {
  const searchTasks = createSearchTasksTool(tasksReader)

  const askClarification = tool({
    description:
      'Ask the user 1 to 3 questions when the task is too vague to split. Answers accepted: true, or accepted: false with errors to fix.',
    inputSchema: AskClarificationInputSchema,
    execute: (input): SubmitResult<DecomposeClarify> => validateClarifyQuestions(input),
  })

  const submitSubtasks = tool({
    description:
      'Submit the proposed subtasks. Answers accepted: true, or accepted: false with errors to fix before you submit again.',
    inputSchema: SubmitSubtasksInputSchema,
    execute: (proposal): SubmitResult<DecomposeProposal> =>
      validateSubtasksProposal(proposal, {
        taskPriority: task.priority,
        existingSubtaskTitles: task.subtasks.map(({ title }) => title),
        mode,
      }),
  })

  if (mode !== 'may-ask') {
    return toolkitOf({ [SEARCH_TASKS_TOOL]: searchTasks, [SUBMIT_SUBTASKS_TOOL]: submitSubtasks }, [
      SUBMIT_SUBTASKS_TOOL,
    ])
  }
  // A proposal wins over questions when one step does both: it is validated work the user
  // still confirms item by item, while the questions would only cost another round trip.
  return toolkitOf(
    {
      [SEARCH_TASKS_TOOL]: searchTasks,
      [ASK_CLARIFICATION_TOOL]: askClarification,
      [SUBMIT_SUBTASKS_TOOL]: submitSubtasks,
    },
    [SUBMIT_SUBTASKS_TOOL, ASK_CLARIFICATION_TOOL],
  )
}

export {
  ASK_CLARIFICATION_TOOL,
  createDecomposeToolkit,
  DECOMPOSE_TOOL_NAMES,
  SUBMIT_SUBTASKS_TOOL,
}
export type { DecomposeToolkit }
