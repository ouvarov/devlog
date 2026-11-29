import type { LlmFailure } from './classify-llm-error.js'
import type { ToolAgentRun } from './run-tool-agent.js'

const LLM_FAILURE_MESSAGES: Record<LlmFailure, string> = {
  'rate-limited': 'The model is rate limited; try again in a minute',
  timeout: 'The model did not answer in time',
  'llm-error': 'The model call failed',
}

const failureMessageOf = (run: ToolAgentRun, maxSteps: number): string => {
  if (run.status === 'failed') return LLM_FAILURE_MESSAGES[run.failure]
  if (run.status === 'step-limit') return `The agent gave no valid answer within ${maxSteps} steps`
  if (run.status === 'no-submit') return 'The agent stopped without an answer'
  return 'The agent answer did not pass validation'
}

const errorDetailOf = (run: ToolAgentRun): string => {
  if (run.status !== 'failed') return run.status
  return run.error instanceof Error ? run.error.message : String(run.error)
}

export { errorDetailOf, failureMessageOf, LLM_FAILURE_MESSAGES }
