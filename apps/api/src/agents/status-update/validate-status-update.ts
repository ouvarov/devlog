import { z } from 'zod'

import {
  STALE_AFTER_DAYS,
  STATUS_MAX_BLOCKERS,
  STATUS_MAX_ITEMS,
  STATUS_MESSAGE_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LINES,
  StatusBlockerSchema,
  type StatusTaskRef,
  type StatusUpdate,
  type StatusUpdateBasis,
  StatusUpdateSchema,
  type StatusUpdateTone,
  StatusUpdateToneSchema,
  type TaskDetail,
  TaskIdSchema,
  type TaskView,
} from '@devlog/shared'

import type { TextLanguage } from '../runtime/detect-text-language.js'
import { formatIssue } from '../runtime/format-issue.js'
import type { RejectedSubmit, SubmitResult } from '../runtime/submit-result.js'
import { composeStatusMessage, summaryLinesOf } from './compose-status-message.js'
import { type TaskActivity, activityOf } from './task-activity.js'

type StatusUpdateInput = {
  tone: StatusUpdateTone
  toneReason: string
  summary: string
  doneIds: number[]
  nextIds: number[]
  blockers: { text: string; taskId?: number }[]
}

type StatusUpdateContext = {
  targetId: number
  task: TaskDetail | null
  blockerTasks: ReadonlyMap<number, TaskDetail | null>
  hasReadTask: boolean
  seenIds: ReadonlySet<number>
  now: Date
  language: TextLanguage
}

type CitedSection = 'done' | 'next' | 'blocker'

type CitedId = { id: number; section: CitedSection }

const StatusUpdateInputSchema = z
  .object({
    tone: StatusUpdateToneSchema,
    toneReason: StatusUpdateSchema.shape.toneReason,
    summary: z.string().trim().min(1).max(STATUS_SUMMARY_MAX_LENGTH),
    doneIds: z.array(TaskIdSchema).max(STATUS_MAX_ITEMS),
    nextIds: z.array(TaskIdSchema).max(STATUS_MAX_ITEMS),
    blockers: z
      .array(
        z
          .object({ text: StatusBlockerSchema.shape.text, taskId: TaskIdSchema.optional() })
          .strict(),
      )
      .max(STATUS_MAX_BLOCKERS),
  })
  .strict()

const TASK_MENTION = /#(\d+)/g
const BROADCAST_MENTION = /@(here|channel|everyone)\b|<!/i
const BULLET_LINE = /^[•*-]\s/
const BROADCAST_MENTION_ERROR = 'Do not mention @here, @channel or @everyone'
const BULLET_LINE_ERROR =
  'The summary is free text without bullet lines: the code adds the Done, Next and Blocked lines from doneIds, nextIds and blockers'

const notSeenError = (id: number): string =>
  `Task ${id} was not returned by get_task or search_tasks in this run: look it up with get_task or search_tasks first`

const citedIdsOf = (input: StatusUpdateInput): CitedId[] => [
  ...input.doneIds.map((id) => ({ id, section: 'done' as const })),
  ...input.nextIds.map((id) => ({ id, section: 'next' as const })),
  ...input.blockers.flatMap(({ taskId }) =>
    taskId === undefined ? [] : [{ id: taskId, section: 'blocker' as const }],
  ),
]

const duplicateErrors = (citedIds: readonly CitedId[]): string[] => {
  const counts = new Map<number, number>()
  citedIds.forEach(({ id }) => counts.set(id, (counts.get(id) ?? 0) + 1))
  return [...counts]
    .filter(([, timesListed]) => timesListed > 1)
    .map(([id]) => `Task ${id} is listed twice`)
}

const ownRowsOf = (task: TaskDetail): ReadonlyMap<number, TaskView> =>
  new Map([task, ...task.subtasks].map((row) => [row.id, row]))

const blockerTaskError = (id: number, context: StatusUpdateContext): string | undefined => {
  if (id === context.targetId) return `Task ${id} is this task and cannot block itself`
  const blockerTask = context.blockerTasks.get(id)
  if (!blockerTask) return `Task ${id} does not exist`
  if (blockerTask.status === 'done') return `Task ${id} is done and no longer blocks`
  return undefined
}

const citedIdError = (
  { id, section }: CitedId,
  ownRows: ReadonlyMap<number, TaskView>,
  context: StatusUpdateContext,
): string | undefined => {
  if (!context.seenIds.has(id)) return notSeenError(id)
  if (section === 'blocker') return blockerTaskError(id, context)

  const row = ownRows.get(id)
  if (!row) {
    return `Task ${id} is not this task or one of its subtasks: list it as a blocker or leave it out`
  }
  if (section === 'done' && row.status !== 'done') {
    return `Task ${id} is ${row.status}, not done: move it to nextIds`
  }
  if (section === 'next' && row.status === 'done') return `Task ${id} is done: move it to doneIds`
  return undefined
}

const isDoneByFacts = (task: TaskDetail): boolean =>
  task.status === 'done' ||
  (task.subtasks.length > 0 && task.subtasks.every(({ status }) => status === 'done'))

const notDoneError = (task: TaskDetail): string =>
  task.subtasks.length > 0
    ? `Task ${task.id} is not done and has open subtasks`
    : `Task ${task.id} is ${task.status}, not done`

const staleError = ({ lastActivityDays }: TaskActivity): string =>
  `No change for ${lastActivityDays} days (stale from ${STALE_AFTER_DAYS}): use at-risk, or blocked if something blocks it`

const noRiskError = ({ lastActivityDays }: TaskActivity): string =>
  `Nothing shows a risk: no blockers and the last change was ${lastActivityDays} days ago`

const errorsIf = (isBroken: boolean, error: string): string[] => (isBroken ? [error] : [])

type ToneFacts = { task: TaskDetail; activity: TaskActivity; hasBlockers: boolean }

const TONE_CHECKS: Record<StatusUpdateTone, (facts: ToneFacts) => string[]> = {
  done: ({ task, hasBlockers }) => [
    ...errorsIf(!isDoneByFacts(task), notDoneError(task)),
    ...errorsIf(hasBlockers, 'A done task has no blockers: leave blockers empty'),
  ],
  blocked: ({ hasBlockers }) => errorsIf(!hasBlockers, 'Tone blocked needs at least one blocker'),
  'on-track': ({ activity, hasBlockers }) => [
    ...errorsIf(activity.isStale, staleError(activity)),
    ...errorsIf(hasBlockers, 'You listed blockers: use at-risk or blocked'),
  ],
  'at-risk': ({ activity, hasBlockers }) =>
    errorsIf(!activity.isStale && !hasBlockers, noRiskError(activity)),
}

const toneErrors = (tone: StatusUpdateTone, facts: ToneFacts): string[] => {
  const { task } = facts
  if (tone !== 'done' && task.status === 'done') return [`Task ${task.id} is done: use tone done`]
  if (tone !== 'done' && isDoneByFacts(task)) {
    return [`All subtasks of task ${task.id} are done: use tone done`]
  }
  return TONE_CHECKS[tone](facts)
}

type ModelText = { field: string; text: string }

const modelTextsOf = (input: StatusUpdateInput): ModelText[] => [
  { field: 'summary', text: input.summary },
  ...input.blockers.map(({ text }, index) => ({ field: `blockers.${index}.text`, text })),
]

const mentionErrors = ({ field, text }: ModelText, allowedIds: ReadonlySet<number>): string[] => {
  const mentionedIds = new Set([...text.matchAll(TASK_MENTION)].map(([, id]) => Number(id)))
  const errors = [...mentionedIds]
    .filter((id) => !allowedIds.has(id))
    .map((id) => `${field} mentions #${id}, which is not in doneIds, nextIds or blockers`)
  if (BROADCAST_MENTION.test(text)) errors.push(BROADCAST_MENTION_ERROR)
  return errors
}

const summaryErrors = (summary: string): string[] => {
  const lines = summaryLinesOf(summary)
  const errors: string[] = []
  if (lines.length > STATUS_SUMMARY_MAX_LINES) {
    errors.push(`Write the summary in at most ${STATUS_SUMMARY_MAX_LINES} lines`)
  }
  if (lines.some((line) => BULLET_LINE.test(line))) errors.push(BULLET_LINE_ERROR)
  return errors
}

const messageTooLongError = (length: number): string =>
  `The message built from the title, the summary and the items is ${length} characters, over ${STATUS_MESSAGE_MAX_LENGTH}: list fewer items or shorten the summary and blocker texts`

const LINE_BREAK = /[\r\n]/

const blockerLineErrors = (input: StatusUpdateInput): string[] =>
  input.blockers.flatMap(({ text }, index) =>
    LINE_BREAK.test(text)
      ? [`blockers.${index}.text has a line break: keep each blocker on one line`]
      : [],
  )

const textErrors = (input: StatusUpdateInput, allowedIds: ReadonlySet<number>): string[] => [
  ...summaryErrors(input.summary),
  ...blockerLineErrors(input),
  ...modelTextsOf(input).flatMap((modelText) => mentionErrors(modelText, allowedIds)),
]

const toTaskRef = ({ id, title, status }: TaskView): StatusTaskRef => ({ id, title, status })

const rowsOf = (ids: readonly number[], rows: ReadonlyMap<number, TaskView>): TaskView[] =>
  ids.flatMap((id) => rows.get(id) ?? [])

type BasisSource = {
  input: StatusUpdateInput
  task: TaskDetail
  ownRows: ReadonlyMap<number, TaskView>
  blockerTasks: ReadonlyMap<number, TaskDetail | null>
  activity: TaskActivity
}

const toBasis = ({
  input,
  task,
  ownRows,
  blockerTasks,
  activity,
}: BasisSource): StatusUpdateBasis => ({
  task: toTaskRef(task),
  parent: task.parent,
  done: rowsOf(input.doneIds, ownRows).map(({ id, title }) => ({ id, title })),
  next: rowsOf(input.nextIds, ownRows).map(toTaskRef),
  blockers: input.blockers.map(({ text, taskId }) => {
    const blockerTask = taskId === undefined ? null : blockerTasks.get(taskId)
    return { text, task: blockerTask ? toTaskRef(blockerTask) : null }
  }),
  subtasks: {
    done: task.subtasks.filter(({ status }) => status === 'done').length,
    total: task.subtasks.length,
  },
  lastActivityDays: activity.lastActivityDays,
  isStale: activity.isStale,
})

const rejected = (errors: string[]): RejectedSubmit => ({ accepted: false, errors })

const idErrorsOf = (
  citedIds: readonly CitedId[],
  ownRows: ReadonlyMap<number, TaskView>,
  context: StatusUpdateContext,
): string[] => [
  ...duplicateErrors(citedIds),
  ...citedIds.flatMap((citedId) => citedIdError(citedId, ownRows, context) ?? []),
]

const allowedMentionIdsOf = (task: TaskDetail, citedIds: readonly CitedId[]): Set<number> =>
  new Set([task.id, ...(task.parent ? [task.parent.id] : []), ...citedIds.map(({ id }) => id)])

const acceptedUpdate = (
  source: BasisSource,
  language: TextLanguage,
): SubmitResult<StatusUpdate> => {
  const { tone, toneReason } = source.input
  const basis = toBasis(source)
  const message = composeStatusMessage({ ...source.input, basis }, language)
  if (message.length > STATUS_MESSAGE_MAX_LENGTH) {
    return rejected([messageTooLongError(message.length)])
  }
  return { accepted: true, value: { tone, toneReason, message, basis } }
}

const validateStatusUpdate = (
  rawInput: StatusUpdateInput,
  context: StatusUpdateContext,
): SubmitResult<StatusUpdate> => {
  const parsed = StatusUpdateInputSchema.safeParse(rawInput)
  if (!parsed.success) return rejected(parsed.error.issues.map(formatIssue))
  const { task, targetId } = context
  if (!task) return rejected([`Task ${targetId} no longer exists`])
  if (!context.hasReadTask) return rejected([`Call get_task with id ${targetId} before you submit`])

  const input = parsed.data
  const citedIds = citedIdsOf(input)
  const ownRows = ownRowsOf(task)
  const idErrors = idErrorsOf(citedIds, ownRows, context)
  if (idErrors.length > 0) return rejected(idErrors)

  const activity = activityOf(task, context.now)
  const errors = [
    ...toneErrors(input.tone, { task, activity, hasBlockers: input.blockers.length > 0 }),
    ...textErrors(input, allowedMentionIdsOf(task, citedIds)),
  ]
  if (errors.length > 0) return rejected(errors)

  const { blockerTasks } = context
  return acceptedUpdate({ input, task, ownRows, blockerTasks, activity }, context.language)
}

export { validateStatusUpdate }
export type { StatusUpdateContext, StatusUpdateInput }
