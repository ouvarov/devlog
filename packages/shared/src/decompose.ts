import { z } from 'zod'

import { AgentMetaSchema, AgentTraceStepSchema } from './agent.js'
import { type Clarification, ClarificationSchema, type Clarify, ClarifySchema } from './clarify.js'
import { hasNoIssues } from './schema-helpers.js'
import {
  TaskDescriptionSchema,
  TaskIdSchema,
  TaskPrioritySchema,
  TaskStatusSchema,
  TaskTitleSchema,
} from './task.js'

const PROPOSAL_MIN_ITEMS = 3
const PROPOSAL_MAX_ITEMS = 8
const PROPOSAL_MAX_ASSUMPTIONS = 5
const ASSUMPTION_MAX_LENGTH = 300

const DecomposeClarificationSchema = ClarificationSchema

const DecomposeRequestSchema = z
  .object({
    taskId: TaskIdSchema,
    clarification: DecomposeClarificationSchema.optional(),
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

const DecomposeItemSchema = z
  .object({
    title: TaskTitleSchema,
    description: TaskDescriptionSchema.optional(),
    priority: TaskPrioritySchema,
    status: TaskStatusSchema,
  })
  .strict()

const AssumptionsSchema = z
  .array(z.string().trim().min(1).max(ASSUMPTION_MAX_LENGTH))
  .max(PROPOSAL_MAX_ASSUMPTIONS)

const DecomposeProposalSchema = z
  .object({
    items: z.array(DecomposeItemSchema).min(PROPOSAL_MIN_ITEMS).max(PROPOSAL_MAX_ITEMS),
    assumptions: AssumptionsSchema,
  })
  .strict()

const DecomposeClarifySchema = ClarifySchema

const DecomposeRunSchema = z.object({
  meta: AgentMetaSchema,
  trace: z.array(AgentTraceStepSchema),
})

const DecomposeResponseSchema = z.discriminatedUnion('kind', [
  DecomposeClarifySchema.extend({
    kind: z.literal('clarify'),
    ...DecomposeRunSchema.shape,
  }).strict(),
  DecomposeProposalSchema.extend({
    kind: z.literal('proposal'),
    ...DecomposeRunSchema.shape,
  }).strict(),
])

type DecomposeClarification = Clarification
type DecomposeRequest = z.infer<typeof DecomposeRequestSchema>
type DecomposeItem = z.infer<typeof DecomposeItemSchema>
type DecomposeProposal = z.infer<typeof DecomposeProposalSchema>
type DecomposeClarify = Clarify
type DecomposeResponse = z.infer<typeof DecomposeResponseSchema>

export {
  ASSUMPTION_MAX_LENGTH,
  AssumptionsSchema,
  DecomposeClarificationSchema,
  DecomposeClarifySchema,
  DecomposeItemSchema,
  DecomposeProposalSchema,
  DecomposeRequestSchema,
  DecomposeResponseSchema,
  PROPOSAL_MAX_ASSUMPTIONS,
  PROPOSAL_MAX_ITEMS,
  PROPOSAL_MIN_ITEMS,
}
export type {
  DecomposeClarification,
  DecomposeClarify,
  DecomposeItem,
  DecomposeProposal,
  DecomposeRequest,
  DecomposeResponse,
}
