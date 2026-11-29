import { z } from 'zod'

import { parseJsonLine, promptLinesOf } from './mock-prompt.js'
import {
  type MockCallOptions,
  type MockGenerateResult,
  type MockScript,
  textStep,
  toolCallStep,
  toolOutputsIn,
} from './scripted-model.js'

const MOCK_TITLE_MAX_LENGTH = 60
const MOCK_ITEMS_PER_SECTION = 3

const PromptTaskSchema = z.object({ task: z.object({ id: z.int(), title: z.string() }) })

const ReadTaskRowSchema = z.object({ id: z.int(), title: z.string(), status: z.string() })

const ReadTaskSchema = ReadTaskRowSchema.extend({
  isStale: z.boolean(),
  subtasks: z.array(ReadTaskRowSchema),
})

type ReadTaskRow = z.infer<typeof ReadTaskRowSchema>
type ReadTask = z.infer<typeof ReadTaskSchema>

const promptTaskIdIn = (options: MockCallOptions): number | undefined => {
  for (const line of promptLinesOf(options.prompt)) {
    const prompt = PromptTaskSchema.safeParse(parseJsonLine(line))
    if (prompt.success) return prompt.data.task.id
  }
  return undefined
}

const shortTitleOf = (title: string): string => title.trim().slice(0, MOCK_TITLE_MAX_LENGTH)

const isDone = ({ status }: ReadTaskRow): boolean => status === 'done'

const toneOf = (task: ReadTask): string => {
  const hasAllSubtasksDone = task.subtasks.length > 0 && task.subtasks.every(isDone)
  if (isDone(task) || hasAllSubtasksDone) return 'done'
  return task.isStale ? 'at-risk' : 'on-track'
}

const sectionsOf = (task: ReadTask): { done: ReadTaskRow[]; next: ReadTaskRow[] } => {
  if (task.subtasks.length === 0) {
    return isDone(task) ? { done: [task], next: [] } : { done: [], next: [task] }
  }
  return {
    done: task.subtasks.filter(isDone).slice(0, MOCK_ITEMS_PER_SECTION),
    next: task.subtasks.filter((subtask) => !isDone(subtask)).slice(0, MOCK_ITEMS_PER_SECTION),
  }
}

const lineOf = (label: string, { id, title }: ReadTaskRow): string =>
  `• ${label}: #${id} ${shortTitleOf(title)}`

const readTask = (options: MockCallOptions): MockGenerateResult => {
  const id = promptTaskIdIn(options)
  if (id === undefined) return textStep('The mock found no task id in the prompt.')
  return toolCallStep('get_task', { id })
}

const submitUpdateOfReadTask = (options: MockCallOptions): MockGenerateResult => {
  const read = ReadTaskSchema.safeParse(toolOutputsIn(options.prompt, 'get_task').at(-1))
  if (!read.success) return textStep('The mock could not read the task.')

  const task = read.data
  const tone = toneOf(task)
  const { done, next } = sectionsOf(task)
  return toolCallStep('submit_status_update', {
    tone,
    toneReason: `Mock reason: the tone ${tone} follows the task status and subtasks.`,
    message: [
      `Mock status update for *${shortTitleOf(task.title)}* (#${task.id})`,
      ...done.map((row) => lineOf('Done', row)),
      ...next.map((row) => lineOf('Next', row)),
    ].join('\n'),
    doneIds: done.map(({ id }) => id),
    nextIds: next.map(({ id }) => id),
    blockers: [],
  })
}

const STATUS_UPDATE_MOCK_SCRIPT: MockScript = [readTask, submitUpdateOfReadTask]

export { STATUS_UPDATE_MOCK_SCRIPT }
