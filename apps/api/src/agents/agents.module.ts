import { Module } from '@nestjs/common'

import { LlmModule } from '../llm/llm.module.js'
import { TasksModule } from '../tasks/tasks.module.js'
import { AgentsController } from './agents.controller.js'
import { AgentsService } from './agents.service.js'
import { DecomposeAgent } from './decompose/decompose.agent.js'
import { DraftTaskAgent } from './draft-task/draft-task.agent.js'
import { PrioritizeAgent } from './prioritize/prioritize.agent.js'
import { StatusUpdateAgent } from './status-update/status-update.agent.js'

@Module({
  imports: [LlmModule, TasksModule],
  controllers: [AgentsController],
  providers: [AgentsService, PrioritizeAgent, DecomposeAgent, DraftTaskAgent, StatusUpdateAgent],
})
export class AgentsModule {}
