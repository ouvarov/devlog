import { PGlite } from '@electric-sql/pglite'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { MockLanguageModelV4 } from 'ai/test'
import { count, eq, sql } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import {
  ApiErrorSchema,
  DRAFT_TEXT_MAX_LENGTH,
  type DraftTaskProposal,
  type DraftTaskRequest,
  type DraftTaskResponse,
  DraftTaskResponseSchema,
} from '@devlog/shared'

import { AppModule } from '../../app.module.js'
import { configureHttp } from '../../app.setup.js'
import type { Database } from '../../db/database.js'
import { DRIZZLE, PGLITE } from '../../db/db.tokens.js'
import { tasks } from '../../db/schema/index.js'
import type { LlmConnection } from '../../llm/llm-connection.js'
import { LLM } from '../../llm/llm.tokens.js'
import { pickDemoMockScript } from '../../llm/mock/demo-mock-scripts.js'
import { badRequestError, rateLimitError, timeoutAbortError } from '../../llm/mock/mock-failures.js'
import {
  type MockCallOptions,
  type MockScript,
  type MockScriptPicker,
  createScriptedModel,
  failingStep,
  toolCallStep,
} from '../../llm/mock/scripted-model.js'

const E2E_MODEL_ID = 'e2e-mock'
const MISSING_TASK_ID = 999_999
const MAX_STEPS = 6
const PARENT_TITLE = 'Improve onboarding'
const KNOWN_TITLE = 'Add a dark theme to the board'

type SeededTaskIds = {
  parent: number
  done: number
  subtask: number
  known: number
}

const createApp = async (llm: LlmConnection): Promise<NestExpressApplication> => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PGLITE)
    .useFactory({ factory: () => PGlite.create('memory://') })
    .overrideProvider(LLM)
    .useValue(llm)
    .compile()

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false })
  configureHttp(app)
  return app.init()
}

const seedTasks = async (db: Database): Promise<SeededTaskIds> => {
  const [parent, done, known] = await db
    .insert(tasks)
    .values([
      { title: PARENT_TITLE, priority: 'high' },
      { title: 'Ship the release', status: 'done', completedAt: new Date() },
      { title: KNOWN_TITLE, status: 'in-progress' },
    ])
    .returning({ id: tasks.id })
  if (!parent || !done || !known) throw new Error('Seeding failed')

  const [subtask] = await db
    .insert(tasks)
    .values({ title: 'Add a welcome email', parentId: parent.id })
    .returning({ id: tasks.id })
  if (!subtask) throw new Error('Seeding the subtask failed')

  return { parent: parent.id, done: done.id, subtask: subtask.id, known: known.id }
}

const toolNamesOf = (options: MockCallOptions | undefined): string[] =>
  options?.tools?.map(({ name }) => name) ?? []

const traceToolNamesOf = (response: DraftTaskResponse): string[] =>
  response.trace.flatMap(({ toolCalls }) => toolCalls.map(({ toolName }) => toolName))

const proposalOf = (response: DraftTaskResponse): DraftTaskProposal | undefined =>
  response.kind === 'proposal' ? response.proposal : undefined

const searchStep = toolCallStep('search_tasks', { query: 'onboarding theme release welcome' })

const submitStep = (draft: Record<string, unknown>) =>
  toolCallStep('submit_draft', {
    decision: 'new',
    title: 'Add an export button',
    priority: 'medium',
    priorityReason: 'Same as most open tasks',
    reason: 'No task covers export',
    assumptions: ['CSV is enough'],
    ...draft,
  })

const validSubmit = submitStep({})

describe('POST /agents/draft-task (e2e)', () => {
  let app: NestExpressApplication
  let db: Database
  let taskIds: SeededTaskIds
  let script: MockScript | MockScriptPicker = pickDemoMockScript
  let modelCalls: MockCallOptions[] = []

  const delegatingModel = new MockLanguageModelV4({
    provider: 'mock',
    modelId: E2E_MODEL_ID,
    doGenerate: (options) => {
      modelCalls.push(options)
      return createScriptedModel(script).doGenerate(options)
    },
  })

  const api = () => request(app.getHttpServer())

  const draftTask = async (body: DraftTaskRequest): Promise<DraftTaskResponse> => {
    const response = await api().post('/agents/draft-task').send(body).expect(200)
    return DraftTaskResponseSchema.parse(response.body)
  }

  const countTasks = async (): Promise<number> => {
    const [row] = await db.select({ total: count() }).from(tasks)
    return row?.total ?? 0
  }

  beforeAll(async () => {
    app = await createApp({
      isConfigured: true,
      provider: 'mock',
      modelId: E2E_MODEL_ID,
      model: delegatingModel,
    })
    db = app.get<Database>(DRIZZLE)
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(async () => {
    await db.execute(sql`truncate table ${tasks} restart identity`)
    taskIds = await seedTasks(db)
    script = pickDemoMockScript
    modelCalls = []
  })

  describe('with the demo mock', () => {
    it('asks 1 to 3 questions about a vague text after a search', async () => {
      const response = await draftTask({ text: 'Login bug' })

      expect(response.kind).toBe('clarify')
      const questions = response.kind === 'clarify' ? response.questions : []
      expect(questions.length).toBeGreaterThanOrEqual(1)
      expect(questions.length).toBeLessThanOrEqual(3)
      expect(response.meta).toMatchObject({ source: 'llm', stoppedBy: 'submitted' })
      expect(traceToolNamesOf(response)).toEqual(['search_tasks', 'ask_clarification'])
      expect(toolNamesOf(modelCalls[0])).toEqual([
        'search_tasks',
        'get_task',
        'ask_clarification',
        'submit_draft',
      ])
    })

    it('proposes a new task after the answers, without offering ask_clarification', async () => {
      const clarify = await draftTask({ text: 'Login bug' })
      const questions = clarify.kind === 'clarify' ? clarify.questions : []
      modelCalls = []

      const response = await draftTask({
        text: 'Login bug',
        clarification: { questions, answers: questions.map(() => 'The reset link expires') },
      })

      expect(proposalOf(response)).toMatchObject({
        decision: 'new',
        title: 'Login bug',
        status: 'todo',
      })
      expect(modelCalls.length).toBeGreaterThan(0)
      expect(modelCalls.flatMap(toolNamesOf)).not.toContain('ask_clarification')
      expect(JSON.stringify(modelCalls[0]?.prompt)).toContain('The reset link expires')
    })

    it('points to the existing task when the text is its title', async () => {
      const response = await draftTask({ text: KNOWN_TITLE })

      expect(proposalOf(response)).toMatchObject({
        decision: 'duplicate',
        duplicateOf: { id: taskIds.known, title: KNOWN_TITLE, status: 'in-progress' },
      })
    })

    it('proposes a task with an assumption when the user wants no questions', async () => {
      const response = await draftTask({ text: 'Login bug', skipClarification: true })

      expect(proposalOf(response)?.assumptions.length).toBeGreaterThanOrEqual(1)
      expect(modelCalls.flatMap(toolNamesOf)).not.toContain('ask_clarification')
    })
  })

  describe('before the model', () => {
    it.each([
      ['an empty text', { text: '   ' }, ['text']],
      ['a text over the limit', { text: 'x'.repeat(DRAFT_TEXT_MAX_LENGTH + 1) }, ['text']],
      ['an unknown field', { text: 'Login bug', parentId: 1 }, ['parentId']],
      [
        'clarification together with skipClarification',
        {
          text: 'Login bug',
          clarification: { questions: ['What is broken?'], answers: ['The reset link'] },
          skipClarification: true,
        },
        ['skipClarification'],
      ],
      [
        'answers that do not match the questions',
        {
          text: 'Login bug',
          clarification: { questions: ['What is broken?', 'Where?'], answers: ['The reset link'] },
        },
        ['clarification', 'answers'],
      ],
    ])('answers 400 for %s without calling the model', async (_case, body, path) => {
      const response = await api().post('/agents/draft-task').send(body).expect(400)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError.code).toBe('VALIDATION_FAILED')
      expect(apiError.issues).toEqual([expect.objectContaining({ path })])
      expect(modelCalls).toHaveLength(0)
    })
  })

  describe('with scripted answers', () => {
    it('takes the parent of a subtask from the database', async () => {
      script = [
        searchStep,
        submitStep({ decision: 'subtask', parentId: taskIds.parent, title: 'Add a product tour' }),
      ]

      const response = await draftTask({ text: 'Add a product tour for new users' })

      expect(proposalOf(response)).toMatchObject({
        decision: 'subtask',
        title: 'Add a product tour',
        parent: { id: taskIds.parent, title: PARENT_TITLE },
      })
      expect(response.meta).toMatchObject({ stoppedBy: 'submitted', steps: 2 })
    })

    it.each([
      [
        'a parent it has not looked up',
        () => ({ decision: 'subtask', parentId: MISSING_TASK_ID }),
        'was not returned by search_tasks or get_task',
      ],
      [
        'a parent that is a subtask',
        () => ({ decision: 'subtask', parentId: taskIds.subtask }),
        'is a subtask',
      ],
      ['a done parent', () => ({ decision: 'subtask', parentId: taskIds.done }), 'is done'],
      ['a new task with a title it has seen', () => ({ title: KNOWN_TITLE }), 'has the same title'],
    ])('returns the proposal after a rejected submit with %s', async (_case, draftOf, error) => {
      script = [searchStep, submitStep(draftOf()), validSubmit]

      const response = await draftTask({ text: 'Add an export button' })

      expect(proposalOf(response)?.decision).toBe('new')
      expect(response.trace[1]?.toolCalls[0]).toMatchObject({
        toolName: 'submit_draft',
        isRejectedSubmit: true,
      })
      expect(response.trace[1]?.toolCalls[0]?.output).toContain(error)
      expect(response.trace[2]?.toolCalls[0]?.isRejectedSubmit).toBe(false)
    })

    it('rejects an existing task id that no tool returned in this run', async () => {
      script = [
        toolCallStep('search_tasks', { query: 'onboarding' }),
        submitStep({ decision: 'duplicate', duplicateOfId: taskIds.known }),
        validSubmit,
      ]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[1]?.toolCalls[0]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[1]?.toolCalls[0]?.output).toContain(
        `Task ${taskIds.known} was not returned by search_tasks or get_task`,
      )
      expect(proposalOf(response)?.decision).toBe('new')
    })

    it('rejects a parent deleted after the search found it', async () => {
      script = [
        searchStep,
        async () => {
          await db.delete(tasks).where(eq(tasks.id, taskIds.known))
          return submitStep({ decision: 'subtask', parentId: taskIds.known })
        },
        validSubmit,
      ]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[1]?.toolCalls[0]?.output).toContain(
        `Task ${taskIds.known} does not exist`,
      )
      expect(proposalOf(response)?.decision).toBe('new')
    })

    it('accepts the parent that get_task returned for a subtask without another lookup', async () => {
      script = [
        toolCallStep('search_tasks', { query: 'welcome' }),
        toolCallStep('get_task', { id: taskIds.subtask }),
        submitStep({ decision: 'subtask', parentId: taskIds.parent, title: 'Add a product tour' }),
      ]

      const response = await draftTask({ text: 'Add a product tour for new users' })

      expect(response.trace[0]?.toolCalls[0]?.output).not.toContain(PARENT_TITLE)
      expect(proposalOf(response)).toMatchObject({
        decision: 'subtask',
        parent: { id: taskIds.parent, title: PARENT_TITLE },
      })
      expect(response.meta.steps).toBe(3)
    })

    it('counts a task read with get_task as seen', async () => {
      script = [
        toolCallStep('search_tasks', { query: 'onboarding' }),
        toolCallStep('get_task', { id: taskIds.known }),
        submitStep({ title: KNOWN_TITLE }),
        validSubmit,
      ]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[2]?.toolCalls[0]?.output).toContain(
        `Task ${taskIds.known} has the same title`,
      )
      expect(proposalOf(response)?.title).toBe('Add an export button')
    })

    it('rejects a submit before any search', async () => {
      script = [validSubmit, searchStep, validSubmit]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[0]?.toolCalls[0]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[0]?.toolCalls[0]?.output).toContain('Call search_tasks')
      expect(response.meta.steps).toBe(3)
    })

    it('does not count a search that answered with the short-words error', async () => {
      script = [toolCallStep('search_tasks', { query: 'ab' }), validSubmit, searchStep, validSubmit]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[0]?.toolCalls[0]?.output).toContain('Use words of at least')
      expect(response.trace[1]?.toolCalls[0]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[1]?.toolCalls[0]?.output).toContain('Call search_tasks')
      expect(response.meta.steps).toBe(4)
    })

    it('counts a search that found no tasks', async () => {
      script = [toolCallStep('search_tasks', { query: 'spreadsheet' }), validSubmit]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[0]?.toolCalls[0]?.output).toBe(JSON.stringify({ tasks: [] }))
      expect(proposalOf(response)?.decision).toBe('new')
      expect(response.meta.steps).toBe(2)
    })

    it('rejects a submit that comes in the same step as the search', async () => {
      const subtaskSubmit = submitStep({ decision: 'subtask', parentId: taskIds.parent })
      script = [
        { ...searchStep, content: [...searchStep.content, ...subtaskSubmit.content] },
        validSubmit,
      ]

      const response = await draftTask({ text: 'Add an export button' })

      expect(response.trace[0]?.toolCalls.map(({ toolName }) => toolName)).toEqual([
        'search_tasks',
        'submit_draft',
      ])
      expect(response.trace[0]?.toolCalls[1]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[0]?.toolCalls[1]?.output).toContain('Call search_tasks')
      expect(proposalOf(response)?.decision).toBe('new')
    })

    it('answers 422 AGENT_FAILED with the trace when every submit is invalid', async () => {
      script = [searchStep, submitStep({ decision: 'subtask', parentId: taskIds.done })]
      const taskCountBefore = await countTasks()

      const response = await api()
        .post('/agents/draft-task')
        .send({ text: 'Add an export button', skipClarification: true })
        .expect(422)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError).toMatchObject({ statusCode: 422, code: 'AGENT_FAILED' })
      expect(apiError.message).toContain(`${MAX_STEPS} steps`)
      expect(apiError.trace).toHaveLength(MAX_STEPS)
      const submitCalls = apiError.trace?.slice(1).map(({ toolCalls }) => toolCalls[0])
      expect(submitCalls).toHaveLength(MAX_STEPS - 1)
      submitCalls?.forEach((submitCall) => {
        expect(submitCall).toMatchObject({ toolName: 'submit_draft', isRejectedSubmit: true })
        expect(submitCall?.output).toContain(`Task ${taskIds.done} is done`)
      })
      expect(await countTasks()).toBe(taskCountBefore)
    })

    it.each([
      ['a rate limit', rateLimitError(), 'rate limited'],
      ['a provider error', badRequestError(), 'model call failed'],
      ['a timeout', timeoutAbortError(), 'did not answer in time'],
    ])('answers 422 AGENT_FAILED with the trace on %s', async (_case, error, message) => {
      script = [searchStep, failingStep(error)]

      const response = await api()
        .post('/agents/draft-task')
        .send({ text: 'Add an export button' })
        .expect(422)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError.code).toBe('AGENT_FAILED')
      expect(apiError.message).toContain(message)
      expect(apiError.trace?.[0]?.toolCalls[0]?.toolName).toBe('search_tasks')
    })
  })
})
