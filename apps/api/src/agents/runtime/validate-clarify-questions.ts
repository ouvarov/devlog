import { type Clarify, ClarifySchema } from '@devlog/shared'

import { formatIssue } from './format-issue.js'
import type { SubmitResult } from './submit-result.js'

const validateClarifyQuestions = (input: unknown): SubmitResult<Clarify> => {
  const parsed = ClarifySchema.safeParse(input)
  if (!parsed.success) return { accepted: false, errors: parsed.error.issues.map(formatIssue) }

  return { accepted: true, value: parsed.data }
}

export { validateClarifyQuestions }
