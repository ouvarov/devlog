import { tool } from 'ai'
import { z } from 'zod'

import {
  STATUS_BLOCKER_MAX_LENGTH,
  STATUS_MAX_BLOCKERS,
  STATUS_MAX_ITEMS,
  STATUS_REASON_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LINES,
  type StatusUpdate,
  StatusUpdateToneSchema,
  type TaskDetail,
  TaskIdSchema,
  type TaskView,
} from '@devlog/shared'

import type { TasksReader } from '../../tasks/tasks.reader.js'
import { type AgentToolkit, toolkitOf } from '../runtime/agent-toolkit.js'
import type { TextLanguage } from '../runtime/detect-text-language.js'
import type { SubmitResult } from '../runtime/submit-result.js'
import {
  SEARCH_TASKS_TOOL,
  type ToolError,
  createSearchTasksTool,
} from '../tools/search-tasks.tool.js'
import { daysSince } from '../tools/task-age.js'
import { activityOf } from './task-activity.js'
import { type StatusUpdateInput, validateStatusUpdate } from './validate-status-update.js'

const GET_TASK_TOOL = 'get_task'
const SUBMIT_STATUS_UPDATE_TOOL = 'submit_status_update'
const STATUS_UPDATE_TOOL_NAMES = [
  GET_TASK_TOOL,
  SEARCH_TASKS_TOOL,
  SUBMIT_STATUS_UPDATE_TOOL,
] as const

type StatusTaskRow = Pick<TaskView, 'id' | 'title' | 'status' | 'priority' | 'parentId'> & {
  openSubtasks: number
}

type StatusTaskOutput = StatusTaskRow & {
  description: string
  parent: TaskDetail['parent']
  subtasks: StatusTaskRow[]
  lastActivityDays: number
  isStale: boolean
  completedDaysAgo: number | null
  doneSubtasks: number
}

const GetTaskInputSchema = z.object({
  id: TaskIdSchema.describe('Task id from the prompt, a parentId or search_tasks'),
})

const SubmitStatusUpdateInputSchema = z.object({
  tone: StatusUpdateToneSchema.describe(
    'done: the work is finished; blocked: something named stops it now; at-risk: stale or slowed by a blocker; on-track: otherwise',
  ),
  toneReason: z
    .string()
    .describe(`The fact behind the tone, at most ${STATUS_REASON_MAX_LENGTH} characters`),
  summary: z
    .string()
    .describe(
      `1 to ${STATUS_SUMMARY_MAX_LINES} short lines in your own words about the state, the risk and what comes next, at most ${STATUS_SUMMARY_MAX_LENGTH} characters. No bullet lines: the code adds the Done, Next and Blocked lines`,
    ),
  doneIds: z
    .array(TaskIdSchema)
    .describe(`Ids of done subtasks, or of the task itself; at most ${STATUS_MAX_ITEMS}`),
  nextIds: z
    .array(TaskIdSchema)
    .describe(`Ids of open subtasks in order, or of the task itself; at most ${STATUS_MAX_ITEMS}`),
  blockers: z
    .array(
      z.object({
        text: z
          .string()
          .describe(
            `What blocks the work, one line, at most ${STATUS_BLOCKER_MAX_LENGTH} characters`,
          ),
        taskId: TaskIdSchema.optional().describe(
          'Only for another task that get_task or search_tasks returned',
        ),
      }),
    )
    .describe(`At most ${STATUS_MAX_BLOCKERS} blockers`),
})

// No per-row age or staleness: lastActivityDays and isStale are the one staleness the checks use.
const toStatusTaskRow = (task: TaskView): StatusTaskRow => ({
  id: task.id,
  title: task.title,
  status: task.status,
  priority: task.priority,
  parentId: task.parentId,
  openSubtasks: task.subtaskCount - task.subtaskDoneCount,
})

const toStatusTaskOutput = (task: TaskDetail, now: Date): StatusTaskOutput => ({
  ...toStatusTaskRow(task),
  description: task.description,
  parent: task.parent,
  subtasks: task.subtasks.map(toStatusTaskRow),
  ...activityOf(task, now),
  completedDaysAgo: task.completedAt === null ? null : daysSince(task.completedAt, now),
  doneSubtasks: task.subtasks.filter(({ status }) => status === 'done').length,
})

const distinctBlockerIdsOf = (input: StatusUpdateInput): number[] => [
  ...new Set(input.blockers.flatMap(({ taskId }) => (taskId === undefined ? [] : [taskId]))),
]

type StatusUpdateRun = { targetId: number; now: Date; language: TextLanguage }

const createStatusUpdateToolkit = (
  tasksReader: TasksReader,
  { targetId, now, language }: StatusUpdateRun,
): AgentToolkit => {
  const seenIds = new Set<number>()
  const readTaskIds = new Set<number>()

  const rememberTask = (task: TaskDetail): void => {
    seenIds.add(task.id)
    task.subtasks.forEach(({ id }) => seenIds.add(id))
    if (task.parent) seenIds.add(task.parent.id)
    readTaskIds.add(task.id)
  }

  const searchTasks = createSearchTasksTool(tasksReader, (rows) => {
    rows.forEach(({ id }) => seenIds.add(id))
  })

  const getTask = tool({
    description:
      'Read one task with its description, parent, subtasks and how many days ago it last changed.',
    inputSchema: GetTaskInputSchema,
    execute: async ({ id }): Promise<StatusTaskOutput | ToolError> => {
      const task = await tasksReader.findDetail(id)
      if (!task) return { error: `Task ${id} not found` }

      rememberTask(task)
      return toStatusTaskOutput(task, now)
    },
  })

  const submitStatusUpdate = tool({
    description:
      'Submit the status update. Answers accepted: true, or accepted: false with errors to fix before you submit again.',
    inputSchema: SubmitStatusUpdateInputSchema,
    execute: async (input): Promise<SubmitResult<StatusUpdate>> => {
      // Read before the first await: a get_task call in the same step must not count,
      // whichever database call finishes first.
      const hasReadTask = readTaskIds.has(targetId)
      const seenIdsBefore = new Set(seenIds)
      const blockerIds = distinctBlockerIdsOf(input).slice(0, STATUS_MAX_BLOCKERS)
      const [task, ...blockerTasks] = await Promise.all([
        tasksReader.findDetail(targetId),
        ...blockerIds.map((id) => tasksReader.findDetail(id)),
      ])
      return validateStatusUpdate(input, {
        targetId,
        task: task ?? null,
        blockerTasks: new Map(blockerIds.map((id, index) => [id, blockerTasks[index] ?? null])),
        hasReadTask,
        seenIds: seenIdsBefore,
        now,
        language,
      })
    },
  })

  return toolkitOf(
    {
      [GET_TASK_TOOL]: getTask,
      [SEARCH_TASKS_TOOL]: searchTasks,
      [SUBMIT_STATUS_UPDATE_TOOL]: submitStatusUpdate,
    },
    [SUBMIT_STATUS_UPDATE_TOOL],
  )
}

export { createStatusUpdateToolkit, STATUS_UPDATE_TOOL_NAMES, SUBMIT_STATUS_UPDATE_TOOL }
export type { StatusUpdateRun }
