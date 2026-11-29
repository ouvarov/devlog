import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common'

import {
  type AgentsInfo,
  type DecomposeRequest,
  DecomposeRequestSchema,
  type DecomposeResponse,
  type DraftTaskRequest,
  DraftTaskRequestSchema,
  type DraftTaskResponse,
  type PrioritizeRequest,
  PrioritizeRequestSchema,
  type PrioritizeResponse,
  type StatusUpdateRequest,
  StatusUpdateRequestSchema,
  type StatusUpdateResponse,
} from '@devlog/shared'

import { AgentsService } from './agents.service.js'
import { DecomposeAgent } from './decompose/decompose.agent.js'
import { DraftTaskAgent } from './draft-task/draft-task.agent.js'
import { PrioritizeAgent } from './prioritize/prioritize.agent.js'
import { StatusUpdateAgent } from './status-update/status-update.agent.js'

@Controller('agents')
export class AgentsController {
  constructor(
    private readonly agentsService: AgentsService,
    private readonly prioritizeAgent: PrioritizeAgent,
    private readonly decomposeAgent: DecomposeAgent,
    private readonly draftTaskAgent: DraftTaskAgent,
    private readonly statusUpdateAgent: StatusUpdateAgent,
  ) {}

  @Get()
  describe(): AgentsInfo {
    return this.agentsService.describe()
  }

  @Post('prioritize')
  @HttpCode(HttpStatus.OK)
  prioritize(
    @Body({ schema: PrioritizeRequestSchema }) _request: PrioritizeRequest,
  ): Promise<PrioritizeResponse> {
    return this.prioritizeAgent.run()
  }

  @Post('decompose')
  @HttpCode(HttpStatus.OK)
  decompose(
    @Body({ schema: DecomposeRequestSchema }) request: DecomposeRequest,
  ): Promise<DecomposeResponse> {
    return this.decomposeAgent.run(request)
  }

  @Post('draft-task')
  @HttpCode(HttpStatus.OK)
  draftTask(
    @Body({ schema: DraftTaskRequestSchema }) request: DraftTaskRequest,
  ): Promise<DraftTaskResponse> {
    return this.draftTaskAgent.run(request)
  }

  @Post('status-update')
  @HttpCode(HttpStatus.OK)
  statusUpdate(
    @Body({ schema: StatusUpdateRequestSchema }) request: StatusUpdateRequest,
  ): Promise<StatusUpdateResponse> {
    return this.statusUpdateAgent.run(request)
  }
}
