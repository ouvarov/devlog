import {
  type DraftTaskProposal,
  type DraftTaskRequest,
  DraftTaskRequestSchema,
} from '@devlog/shared'

import type { ClarifyErrors, ValidationResult } from '@/types/decompose'
import type { TaskFormValues } from '@/types/taskForm'

import { toClarifyErrors } from './decompose'
import { GENERIC_SUBMIT_MESSAGE, getIssueMessage } from './taskForm'

const toStartRequest = (
  text: string,
  isSkippingQuestions: boolean,
): ValidationResult<DraftTaskRequest, string> => {
  const parsed = DraftTaskRequestSchema.safeParse(
    isSkippingQuestions ? { text, skipClarification: true } : { text },
  )
  if (parsed.success) return { success: true, data: parsed.data }

  const [issue] = parsed.error.issues
  return { success: false, errors: issue ? getIssueMessage(issue) : GENERIC_SUBMIT_MESSAGE }
}

const toSkipRequest = (text: string): DraftTaskRequest => ({ text, skipClarification: true })

const toClarifiedRequest = (
  text: string,
  questions: readonly string[],
  answers: readonly string[],
): ValidationResult<DraftTaskRequest, ClarifyErrors> => {
  const parsed = DraftTaskRequestSchema.safeParse({ text, clarification: { questions, answers } })
  if (parsed.success) return { success: true, data: parsed.data }
  return { success: false, errors: toClarifyErrors(parsed.error.issues) }
}

const toTaskFormValues = ({
  title,
  description,
  status,
  priority,
}: DraftTaskProposal): TaskFormValues => ({
  title,
  description: description ?? '',
  status,
  priority,
})

export { toClarifiedRequest, toSkipRequest, toStartRequest, toTaskFormValues }
