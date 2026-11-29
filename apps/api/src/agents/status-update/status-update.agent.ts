import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'

import {
  type AgentInfo,
  type AgentMeta,
  type StatusUpdate,
  type StatusUpdateRequest,
  type StatusUpdateResponse,
  StatusUpdateSchema,
  type TaskDetail,
} from '@devlog/shared'

import { AgentFailedException } from '../../common/errors/agent-failed.exception.js'
import {
  type ConfiguredLlm,
  type LlmConnection,
  requireConfiguredLlm,
} from '../../llm/llm-connection.js'
import { LLM } from '../../llm/llm.tokens.js'
import { TasksReader } from '../../tasks/tasks.reader.js'
import { errorDetailOf, failureMessageOf } from '../runtime/agent-failure.js'
import { type ToolAgentRun, runToolAgent } from '../runtime/run-tool-agent.js'
import { buildStatusUpdatePrompt, replyLanguageOf } from './status-update-prompt.js'
import {
  STATUS_UPDATE_TOOL_NAMES,
  SUBMIT_STATUS_UPDATE_TOOL,
  createStatusUpdateToolkit,
} from './status-update-tools.js'
import { STATUS_UPDATE_INSTRUCTIONS } from './status-update.instructions.js'

const STATUS_UPDATE_MAX_STEPS = 6

const STATUS_UPDATE_AGENT_INFO: AgentInfo = {
  name: 'status-update',
  maxSteps: STATUS_UPDATE_MAX_STEPS,
  tools: [...STATUS_UPDATE_TOOL_NAMES],
}

const answerOf = (run: ToolAgentRun): StatusUpdate | undefined => {
  if (run.status !== 'submitted' || run.toolName !== SUBMIT_STATUS_UPDATE_TOOL) return undefined

  const update = StatusUpdateSchema.safeParse(run.submission)
  return update.success ? update.data : undefined
}

@Injectable()
export class StatusUpdateAgent {
  private readonly logger = new Logger(StatusUpdateAgent.name)

  constructor(
    @Inject(LLM) private readonly llm: LlmConnection,
    private readonly tasksReader: TasksReader,
  ) {}

  async run(request: StatusUpdateRequest): Promise<StatusUpdateResponse> {
    const llm = requireConfiguredLlm(this.llm)
    const task = await this.findTask(request.taskId)
    const now = new Date()
    const toolkit = createStatusUpdateToolkit(this.tasksReader, {
      targetId: task.id,
      now,
      language: replyLanguageOf(task),
    })

    const run = await runToolAgent({
      model: llm.model,
      instructions: STATUS_UPDATE_INSTRUCTIONS,
      prompt: buildStatusUpdatePrompt(task),
      ...toolkit,
      maxSteps: STATUS_UPDATE_MAX_STEPS,
    })
    return this.toResponse(llm, run)
  }

  private async findTask(taskId: number): Promise<TaskDetail> {
    const task = await this.tasksReader.findDetail(taskId)
    if (!task) throw new NotFoundException(`Task ${taskId} not found`)
    return task
  }

  private toResponse(llm: ConfiguredLlm, run: ToolAgentRun): StatusUpdateResponse {
    const update = answerOf(run)
    if (!update) {
      this.logger.warn(`status-update failed after ${run.stepCount} steps: ${errorDetailOf(run)}`)
      throw new AgentFailedException(failureMessageOf(run, STATUS_UPDATE_MAX_STEPS), run.trace)
    }

    this.logger.log(
      `status-update answered ${update.tone} in ${run.stepCount} steps, ${run.durationMs} ms`,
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
    return { update, meta, trace: run.trace }
  }
}

export { STATUS_UPDATE_AGENT_INFO, STATUS_UPDATE_MAX_STEPS }
