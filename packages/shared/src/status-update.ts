import { z } from 'zod'

import { AgentMetaSchema, AgentTraceStepSchema } from './agent.js'
import { TaskIdSchema, TaskParentSchema, TaskStatusSchema } from './task.js'

const STATUS_UPDATE_TONES = ['done', 'on-track', 'at-risk', 'blocked'] as const
const STATUS_MESSAGE_MAX_LENGTH = 1000
const STATUS_SUMMARY_MAX_LENGTH = 400
const STATUS_SUMMARY_MAX_LINES = 3
const STATUS_REASON_MAX_LENGTH = 300
const STATUS_BLOCKER_MAX_LENGTH = 200
const STATUS_MAX_BLOCKERS = 3
const STATUS_MAX_ITEMS = 10
const STALE_AFTER_DAYS = 5

const StatusUpdateRequestSchema = z.object({ taskId: TaskIdSchema }).strict()

const StatusUpdateToneSchema = z.enum(STATUS_UPDATE_TONES)

const StatusTaskRefSchema = z
  .object({ id: TaskIdSchema, title: z.string(), status: TaskStatusSchema })
  .strict()

const StatusDoneItemSchema = z.object({ id: TaskIdSchema, title: z.string() }).strict()

const StatusBlockerSchema = z
  .object({
    text: z.string().trim().min(1).max(STATUS_BLOCKER_MAX_LENGTH),
    task: StatusTaskRefSchema.nullable(),
  })
  .strict()

const StatusUpdateBasisSchema = z
  .object({
    task: StatusTaskRefSchema,
    parent: TaskParentSchema.nullable(),
    done: z.array(StatusDoneItemSchema).max(STATUS_MAX_ITEMS),
    next: z.array(StatusTaskRefSchema).max(STATUS_MAX_ITEMS),
    blockers: z.array(StatusBlockerSchema).max(STATUS_MAX_BLOCKERS),
    subtasks: z.object({ done: z.int().nonnegative(), total: z.int().nonnegative() }).strict(),
    lastActivityDays: z.int().nonnegative(),
    isStale: z.boolean(),
  })
  .strict()

const StatusUpdateSchema = z
  .object({
    tone: StatusUpdateToneSchema,
    toneReason: z.string().trim().min(1).max(STATUS_REASON_MAX_LENGTH),
    message: z.string().trim().min(1).max(STATUS_MESSAGE_MAX_LENGTH),
    basis: StatusUpdateBasisSchema,
  })
  .strict()

const StatusUpdateResponseSchema = z
  .object({
    update: StatusUpdateSchema,
    meta: AgentMetaSchema,
    trace: z.array(AgentTraceStepSchema),
  })
  .strict()

type StatusUpdateRequest = z.infer<typeof StatusUpdateRequestSchema>
type StatusUpdateTone = z.infer<typeof StatusUpdateToneSchema>
type StatusTaskRef = z.infer<typeof StatusTaskRefSchema>
type StatusDoneItem = z.infer<typeof StatusDoneItemSchema>
type StatusBlocker = z.infer<typeof StatusBlockerSchema>
type StatusUpdateBasis = z.infer<typeof StatusUpdateBasisSchema>
type StatusUpdate = z.infer<typeof StatusUpdateSchema>
type StatusUpdateResponse = z.infer<typeof StatusUpdateResponseSchema>

export {
  STALE_AFTER_DAYS,
  STATUS_BLOCKER_MAX_LENGTH,
  STATUS_MAX_BLOCKERS,
  STATUS_MAX_ITEMS,
  STATUS_MESSAGE_MAX_LENGTH,
  STATUS_REASON_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LINES,
  STATUS_UPDATE_TONES,
  StatusBlockerSchema,
  StatusDoneItemSchema,
  StatusTaskRefSchema,
  StatusUpdateBasisSchema,
  StatusUpdateRequestSchema,
  StatusUpdateResponseSchema,
  StatusUpdateSchema,
  StatusUpdateToneSchema,
}
export type {
  StatusBlocker,
  StatusDoneItem,
  StatusTaskRef,
  StatusUpdate,
  StatusUpdateBasis,
  StatusUpdateRequest,
  StatusUpdateResponse,
  StatusUpdateTone,
}
