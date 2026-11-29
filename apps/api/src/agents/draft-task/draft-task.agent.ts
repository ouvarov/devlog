import { Inject, Injectable, Logger } from '@nestjs/common'

import {
  type AgentInfo,
  type AgentMeta,
  type Clarify,
  ClarifySchema,
  type DraftTaskProposal,
  DraftTaskProposalSchema,
  type DraftTaskRequest,
  type DraftTaskResponse,
} from '@devlog/shared'

import { AgentFailedException } from '../../common/errors/agent-failed.exception.js'
import {
  type ConfiguredLlm,
  type LlmConnection,
  requireConfiguredLlm,
} from '../../llm/llm-connection.js'
import { LLM } from '../../llm/llm.tokens.js'
import { TasksReader } from '../../tasks/tasks.reader.js'
import { OPEN_TASKS_SNAPSHOT_LIMIT } from '../prioritize/prioritize-tools.js'
import { errorDetailOf, failureMessageOf } from '../runtime/agent-failure.js'
import { clarifyModeOf } from '../runtime/clarify-mode.js'
import { type ToolAgentRun, runToolAgent } from '../runtime/run-tool-agent.js'
import { buildDraftTaskPrompt } from './draft-task-prompt.js'
import {
  ASK_CLARIFICATION_TOOL,
  DRAFT_TASK_TOOL_NAMES,
  SUBMIT_DRAFT_TOOL,
  createDraftTaskToolkit,
} from './draft-task-tools.js'
import { DRAFT_TASK_INSTRUCTIONS } from './draft-task.instructions.js'

const DRAFT_TASK_MAX_STEPS = 6

const DRAFT_TASK_AGENT_INFO: AgentInfo = {
  name: 'draft-task',
  maxSteps: DRAFT_TASK_MAX_STEPS,
  tools: [...DRAFT_TASK_TOOL_NAMES],
}

type DraftTaskAnswer =
  ({ kind: 'clarify' } & Clarify) | { kind: 'proposal'; proposal: DraftTaskProposal }

const answerOf = (run: ToolAgentRun): DraftTaskAnswer | undefined => {
  if (run.status !== 'submitted') return undefined

  if (run.toolName === ASK_CLARIFICATION_TOOL) {
    const clarify = ClarifySchema.safeParse(run.submission)
    return clarify.success ? { kind: 'clarify', ...clarify.data } : undefined
  }
  if (run.toolName === SUBMIT_DRAFT_TOOL) {
    const proposal = DraftTaskProposalSchema.safeParse(run.submission)
    return proposal.success ? { kind: 'proposal', proposal: proposal.data } : undefined
  }
  return undefined
}

@Injectable()
export class DraftTaskAgent {
  private readonly logger = new Logger(DraftTaskAgent.name)

  constructor(
    @Inject(LLM) private readonly llm: LlmConnection,
    private readonly tasksReader: TasksReader,
  ) {}

  async run(request: DraftTaskRequest): Promise<DraftTaskResponse> {
    const llm = requireConfiguredLlm(this.llm)
    const openTasks = await this.tasksReader.listOpen({}, OPEN_TASKS_SNAPSHOT_LIMIT)
    const toolkit = createDraftTaskToolkit(this.tasksReader, clarifyModeOf(request))

    const run = await runToolAgent({
      model: llm.model,
      instructions: DRAFT_TASK_INSTRUCTIONS,
      prompt: buildDraftTaskPrompt(request, openTasks),
      ...toolkit,
      maxSteps: DRAFT_TASK_MAX_STEPS,
    })
    return this.toResponse(llm, run)
  }

  private toResponse(llm: ConfiguredLlm, run: ToolAgentRun): DraftTaskResponse {
    const answer = answerOf(run)
    if (!answer) {
      this.logger.warn(`draft-task failed after ${run.stepCount} steps: ${errorDetailOf(run)}`)
      throw new AgentFailedException(failureMessageOf(run, DRAFT_TASK_MAX_STEPS), run.trace)
    }

    this.logger.log(
      `draft-task answered ${answer.kind} in ${run.stepCount} steps, ${run.durationMs} ms`,
    )
    const meta: AgentMeta = {
      provider: llm.provider,
      modelId: llm.modelId,
      source: 'llm',
      stoppedBy: 'submitted',
      steps: run.stepCount,
      usage: run.usage,
      durationMs: run.durationMs,
    }
    return { ...answer, meta, trace: run.trace }
  }
}

export { DRAFT_TASK_AGENT_INFO, DRAFT_TASK_MAX_STEPS }
