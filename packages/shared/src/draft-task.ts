import { z } from 'zod'

import { AgentMetaSchema, AgentTraceStepSchema } from './agent.js'
import { ClarificationSchema, ClarifySchema } from './clarify.js'
import { AssumptionsSchema } from './decompose.js'
import { hasNoIssues } from './schema-helpers.js'
import {
  TaskDescriptionSchema,
  TaskIdSchema,
  TaskParentSchema,
  TaskPrioritySchema,
  TaskStatusSchema,
  TaskTitleSchema,
} from './task.js'

const DRAFT_TEXT_MAX_LENGTH = 2000
const DRAFT_REASON_MAX_LENGTH = 300
const DRAFT_DECISIONS = ['new', 'subtask', 'duplicate'] as const

const DraftTaskRequestSchema = z
  .object({
    text: z.string().trim().min(1).max(DRAFT_TEXT_MAX_LENGTH),
    clarification: ClarificationSchema.optional(),
    skipClarification: z.boolean().optional(),
  })
  .strict()
  .refine(
    ({ clarification, skipClarification }) =>
      clarification === undefined || skipClarification === undefined,
    {
      message: 'Send either clarification or skipClarification, not both',
      path: ['skipClarification'],
      when: hasNoIssues,
    },
  )

const DraftReasonSchema = z.string().trim().min(1).max(DRAFT_REASON_MAX_LENGTH)

const DraftTaskBaseSchema = z
  .object({
    title: TaskTitleSchema,
    description: TaskDescriptionSchema.optional(),
    priority: TaskPrioritySchema,
    status: TaskStatusSchema,
    priorityReason: DraftReasonSchema,
    reason: DraftReasonSchema,
    assumptions: AssumptionsSchema,
  })
  .strict()

const DraftDuplicateOfSchema = z
  .object({ id: TaskIdSchema, title: z.string(), status: TaskStatusSchema })
  .strict()

const DraftTaskProposalSchema = z.discriminatedUnion('decision', [
  DraftTaskBaseSchema.extend({ decision: z.literal('new') }).strict(),
  DraftTaskBaseSchema.extend({ decision: z.literal('subtask'), parent: TaskParentSchema }).strict(),
  DraftTaskBaseSchema.extend({
    decision: z.literal('duplicate'),
    duplicateOf: DraftDuplicateOfSchema,
  }).strict(),
])

const DraftTaskRunSchema = z.object({
  meta: AgentMetaSchema,
  trace: z.array(AgentTraceStepSchema),
})

const DraftTaskResponseSchema = z.discriminatedUnion('kind', [
  ClarifySchema.extend({
    kind: z.literal('clarify'),
    ...DraftTaskRunSchema.shape,
  }).strict(),
  z
    .object({
      kind: z.literal('proposal'),
      proposal: DraftTaskProposalSchema,
      ...DraftTaskRunSchema.shape,
    })
    .strict(),
])

type DraftDecision = (typeof DRAFT_DECISIONS)[number]
type DraftTaskRequest = z.infer<typeof DraftTaskRequestSchema>
type DraftTaskBase = z.infer<typeof DraftTaskBaseSchema>
type DraftDuplicateOf = z.infer<typeof DraftDuplicateOfSchema>
type DraftTaskProposal = z.infer<typeof DraftTaskProposalSchema>
type DraftTaskResponse = z.infer<typeof DraftTaskResponseSchema>

export {
  DRAFT_DECISIONS,
  DRAFT_REASON_MAX_LENGTH,
  DRAFT_TEXT_MAX_LENGTH,
  DraftDuplicateOfSchema,
  DraftTaskBaseSchema,
  DraftTaskProposalSchema,
  DraftTaskRequestSchema,
  DraftTaskResponseSchema,
}
export type {
  DraftDecision,
  DraftDuplicateOf,
  DraftTaskBase,
  DraftTaskProposal,
  DraftTaskRequest,
  DraftTaskResponse,
}
