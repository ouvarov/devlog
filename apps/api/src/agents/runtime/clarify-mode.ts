import type { Clarification } from '@devlog/shared'

type ClarifyMode = 'may-ask' | 'answered' | 'skip-questions'

type ClarifyRequest = {
  clarification?: Clarification
  skipClarification?: boolean
}

const clarifyModeOf = (request: ClarifyRequest): ClarifyMode => {
  if (request.clarification) return 'answered'
  if (request.skipClarification) return 'skip-questions'
  return 'may-ask'
}

export { clarifyModeOf }
export type { ClarifyMode, ClarifyRequest }
