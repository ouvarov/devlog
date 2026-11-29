import { PGlite } from '@electric-sql/pglite'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import { MockLanguageModelV4 } from 'ai/test'
import { asc, sql } from 'drizzle-orm'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import {
  ApiErrorSchema,
  type StatusUpdateResponse,
  StatusUpdateResponseSchema,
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
  toolOutputsIn,
} from '../../llm/mock/scripted-model.js'

const E2E_MODEL_ID = 'e2e-mock'
const MISSING_TASK_ID = 999_999
const OUT_OF_RANGE_TASK_ID = 3_000_000_000
const MAX_STEPS = 6
const DAY_MS = 24 * 60 * 60 * 1000
const STALE_DAYS_AGO = 10
const PARENT_TITLE = 'Improve onboarding'
const BLOCKER_TITLE = 'Get access to the mail provider'

type SeededTaskIds = {
  mixed: number
  mixedDone: number
  mixedTodo: number
  allDone: number
  stale: number
  staleParent: number
  done: number
  ukrainian: number
  blocker: number
}

type TaskSnapshot = { id: number; updatedAt: Date }[]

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
  const staleAt = new Date(Date.now() - STALE_DAYS_AGO * DAY_MS)
  const [mixed, allDone, stale, staleParent, done, ukrainian, blocker] = await db
    .insert(tasks)
    .values([
      { title: PARENT_TITLE, status: 'in-progress' },
      { title: 'Ship the release', status: 'in-progress' },
      { title: 'Migrate the reports', status: 'in-progress', updatedAt: staleAt },
      { title: 'Rework the billing page', status: 'in-progress', updatedAt: staleAt },
      { title: 'Write the changelog', status: 'done', completedAt: new Date() },
      {
        title: 'Оновити документацію API',
        description: 'Описати нові ендпоінти для звітів',
      },
      {
        title: BLOCKER_TITLE,
        status: 'in-progress',
        description: 'The welcome email waits for this mail access',
      },
    ])
    .returning({ id: tasks.id })
  if (!mixed || !allDone || !stale || !staleParent || !done || !ukrainian || !blocker) {
    throw new Error('Seeding failed')
  }

  const [mixedDone, mixedTodo] = await db
    .insert(tasks)
    .values([
      { title: 'Add a welcome email', status: 'done', parentId: mixed.id, completedAt: new Date() },
      { title: 'Add a product tour', parentId: mixed.id },
      { title: 'Tag the build', status: 'done', parentId: allDone.id, completedAt: new Date() },
      { title: 'Publish the notes', status: 'done', parentId: allDone.id, completedAt: new Date() },
      { title: 'Move the invoices table', parentId: staleParent.id },
    ])
    .returning({ id: tasks.id })
  if (!mixedDone || !mixedTodo) throw new Error('Seeding the subtasks failed')

  return {
    mixed: mixed.id,
    mixedDone: mixedDone.id,
    mixedTodo: mixedTodo.id,
    allDone: allDone.id,
    stale: stale.id,
    staleParent: staleParent.id,
    done: done.id,
    ukrainian: ukrainian.id,
    blocker: blocker.id,
  }
}

const toolNamesOf = (options: MockCallOptions | undefined): string[] =>
  options?.tools?.map(({ name }) => name) ?? []

const traceToolNamesOf = (response: StatusUpdateResponse): string[] =>
  response.trace.flatMap(({ toolCalls }) => toolCalls.map(({ toolName }) => toolName))

const submitCallsOf = (response: StatusUpdateResponse) =>
  response.trace
    .flatMap(({ toolCalls }) => toolCalls)
    .filter(({ toolName }) => toolName === 'submit_status_update')

const readStep = (id: number) => toolCallStep('get_task', { id })

const submitStep = (update: Record<string, unknown>) =>
  toolCallStep('submit_status_update', {
    tone: 'on-track',
    toneReason: 'One subtask is done and the next one is open',
    summary: 'On track',
    blockers: [],
    ...update,
  })

describe('POST /agents/status-update (e2e)', () => {
  let app: NestExpressApplication
  let db: Database
  let taskIds: SeededTaskIds
  let tasksBefore: TaskSnapshot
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

  const statusUpdate = async (taskId: number): Promise<StatusUpdateResponse> => {
    const response = await api().post('/agents/status-update').send({ taskId }).expect(200)
    return StatusUpdateResponseSchema.parse(response.body)
  }

  const snapshotTasks = (): Promise<TaskSnapshot> =>
    db.select({ id: tasks.id, updatedAt: tasks.updatedAt }).from(tasks).orderBy(asc(tasks.id))

  const validMixedSubmit = () =>
    submitStep({
      summary: 'The welcome email is out, the tour is next.',
      doneIds: [taskIds.mixedDone],
      nextIds: [taskIds.mixedTodo],
    })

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
    tasksBefore = await snapshotTasks()
    script = pickDemoMockScript
    modelCalls = []
  })

  afterEach(async () => {
    expect(await snapshotTasks()).toEqual(tasksBefore)
  })

  describe('with the demo mock', () => {
    it('writes an on-track update for a task with mixed subtasks after reading it', async () => {
      const response = await statusUpdate(taskIds.mixed)

      expect(response.update.tone).toBe('on-track')
      expect(response.update.basis).toMatchObject({
        task: { id: taskIds.mixed, title: PARENT_TITLE, status: 'in-progress' },
        parent: null,
        done: [{ id: taskIds.mixedDone, title: 'Add a welcome email' }],
        next: [{ id: taskIds.mixedTodo, title: 'Add a product tour', status: 'todo' }],
        subtasks: { done: 1, total: 2 },
        isStale: false,
      })
      expect(response.update.message.split('\n')).toEqual([
        `*${PARENT_TITLE}* — On track`,
        `Mock summary for *${PARENT_TITLE}*: no real model was called.`,
        '• Done: Add a welcome email',
        '• Next: Add a product tour',
      ])
      expect(response.meta).toMatchObject({ source: 'llm', stoppedBy: 'submitted', steps: 2 })
      expect(traceToolNamesOf(response)).toEqual(['get_task', 'submit_status_update'])
      expect(toolNamesOf(modelCalls[0])).toEqual([
        'get_task',
        'search_tasks',
        'submit_status_update',
      ])
    })

    it('reads a task whose subtasks are all done as done', async () => {
      const response = await statusUpdate(taskIds.allDone)

      expect(response.update.tone).toBe('done')
      expect(response.update.basis.subtasks).toEqual({ done: 2, total: 2 })
    })

    it('reads a stale in-progress task as at risk', async () => {
      const response = await statusUpdate(taskIds.stale)

      expect(response.update.tone).toBe('at-risk')
      expect(response.update.basis).toMatchObject({
        isStale: true,
        lastActivityDays: STALE_DAYS_AGO,
      })
    })

    it('counts a subtask changed today as activity of a stale parent', async () => {
      const response = await statusUpdate(taskIds.staleParent)

      expect(response.update.tone).toBe('on-track')
      expect(response.update.basis).toMatchObject({ isStale: false, lastActivityDays: 0 })
    })

    it('gives the model one staleness for a stale parent, without per-row age', async () => {
      await statusUpdate(taskIds.staleParent)

      const [readOutput] = toolOutputsIn(modelCalls[1]?.prompt ?? [], 'get_task')
      expect(readOutput).toMatchObject({ lastActivityDays: 0, isStale: false })
      expect(JSON.stringify(readOutput)).not.toMatch(/staleDays|ageDays/)
    })

    it('reads a done task as done', async () => {
      const response = await statusUpdate(taskIds.done)

      expect(response.update.tone).toBe('done')
      expect(response.update.basis.done).toEqual([
        { id: taskIds.done, title: 'Write the changelog' },
      ])
    })

    it('takes the parent of a subtask from the database', async () => {
      const response = await statusUpdate(taskIds.mixedTodo)

      expect(response.update.basis.parent).toEqual({ id: taskIds.mixed, title: PARENT_TITLE })
      expect(response.update.basis.next).toEqual([
        { id: taskIds.mixedTodo, title: 'Add a product tour', status: 'todo' },
      ])
    })

    it('asks for Ukrainian on a Ukrainian task and labels the message in Ukrainian', async () => {
      const response = await statusUpdate(taskIds.ukrainian)

      expect(JSON.stringify(modelCalls[0]?.prompt)).toContain('in Ukrainian')
      expect(response.update.message.split('\n')).toEqual([
        '*Оновити документацію API* — За планом',
        expect.stringContaining('Mock summary'),
        '• Далі: Оновити документацію API',
      ])
    })
  })

  describe('before the model', () => {
    it('answers 404 for a missing task without calling the model', async () => {
      const response = await api()
        .post('/agents/status-update')
        .send({ taskId: MISSING_TASK_ID })
        .expect(404)

      expect(ApiErrorSchema.parse(response.body).message).toContain(
        `Task ${MISSING_TASK_ID} not found`,
      )
      expect(modelCalls).toHaveLength(0)
    })

    it.each([
      ['a task id that is not a number', { taskId: 'x' }, ['taskId']],
      ['an unknown field', { taskId: 1, tone: 'done' }, ['tone']],
    ])('answers 400 for %s without calling the model', async (_case, body, path) => {
      const response = await api().post('/agents/status-update').send(body).expect(400)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError.code).toBe('VALIDATION_FAILED')
      expect(apiError.issues).toEqual([expect.objectContaining({ path })])
      expect(modelCalls).toHaveLength(0)
    })
  })

  describe('with scripted answers', () => {
    it.each([
      [
        'a submit before get_task',
        () => [validMixedSubmit(), readStep(taskIds.mixed)],
        () => 'Call get_task',
      ],
      [
        'an id no tool returned',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo, taskIds.blocker],
          }),
        ],
        () => `Task ${taskIds.blocker} was not returned by get_task or search_tasks`,
      ],
      [
        'a blocker task no tool returned',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            tone: 'blocked',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
            blockers: [{ text: 'Waiting for mail access', taskId: taskIds.blocker }],
          }),
        ],
        () => `Task ${taskIds.blocker} was not returned by get_task or search_tasks`,
      ],
      [
        'another task in doneIds',
        () => [
          readStep(taskIds.mixed),
          readStep(taskIds.done),
          submitStep({ doneIds: [taskIds.mixedDone, taskIds.done], nextIds: [taskIds.mixedTodo] }),
        ],
        () => `Task ${taskIds.done} is not this task or one of its subtasks`,
      ],
      [
        'a todo subtask in doneIds',
        () => [
          readStep(taskIds.mixed),
          submitStep({ doneIds: [taskIds.mixedDone, taskIds.mixedTodo], nextIds: [] }),
        ],
        () => `Task ${taskIds.mixedTodo} is todo, not done: move it to nextIds`,
      ],
      [
        'a done subtask in nextIds',
        () => [
          readStep(taskIds.mixed),
          submitStep({ doneIds: [], nextIds: [taskIds.mixedTodo, taskIds.mixedDone] }),
        ],
        () => `Task ${taskIds.mixedDone} is done: move it to doneIds`,
      ],
      [
        'tone blocked without a blocker',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            tone: 'blocked',
            summary: 'Blocked',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
          }),
        ],
        () => 'Tone blocked needs at least one blocker',
      ],
      [
        'tone done for a task with open subtasks',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            tone: 'done',
            summary: 'Done',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
          }),
        ],
        () => `Task ${taskIds.mixed} is not done and has open subtasks`,
      ],
      [
        'a summary that mentions an unknown task',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            summary: 'Next: #9999',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
          }),
        ],
        () => 'summary mentions #9999',
      ],
      [
        'a summary that pings @here',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            summary: '@here on track',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
          }),
        ],
        () => 'Do not mention @here, @channel or @everyone',
      ],
      [
        'a blocker text that forges a Done line',
        () => [
          readStep(taskIds.mixed),
          submitStep({
            tone: 'blocked',
            doneIds: [taskIds.mixedDone],
            nextIds: [taskIds.mixedTodo],
            blockers: [{ text: 'CI is down\n• Done: Ship the release' }],
          }),
        ],
        () => 'blockers.0.text has a line break: keep each blocker on one line',
      ],
    ])('returns the update after a rejected submit with %s', async (_case, stepsOf, errorOf) => {
      script = [...stepsOf(), validMixedSubmit()]

      const response = await statusUpdate(taskIds.mixed)

      const [rejected, ...rest] = submitCallsOf(response)
      expect(rejected?.isRejectedSubmit).toBe(true)
      expect(rejected?.output).toContain(errorOf())
      expect(rest.at(-1)?.isRejectedSubmit).toBe(false)
      expect(response.update.tone).toBe('on-track')
    })

    it('rejects tone on-track for a stale task and accepts at-risk', async () => {
      const staleSubmit = (tone: string) =>
        submitStep({ tone, summary: 'Reports', doneIds: [], nextIds: [taskIds.stale] })
      script = [readStep(taskIds.stale), staleSubmit('on-track'), staleSubmit('at-risk')]

      const response = await statusUpdate(taskIds.stale)

      expect(response.trace[1]?.toolCalls[0]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[1]?.toolCalls[0]?.output).toContain(
        `No change for ${STALE_DAYS_AGO} days (stale from 5)`,
      )
      expect(response.update.tone).toBe('at-risk')
    })

    it('accepts a blocker task found by search_tasks and read with get_task', async () => {
      script = [
        readStep(taskIds.mixed),
        toolCallStep('search_tasks', { query: 'mail access' }),
        readStep(taskIds.blocker),
        submitStep({
          tone: 'blocked',
          toneReason: 'The welcome email waits for mail access',
          summary: `*${PARENT_TITLE}*: blocked by #${taskIds.blocker}`,
          doneIds: [taskIds.mixedDone],
          nextIds: [taskIds.mixedTodo],
          blockers: [{ text: 'Waiting for mail access', taskId: taskIds.blocker }],
        }),
      ]

      const response = await statusUpdate(taskIds.mixed)

      expect(response.update.tone).toBe('blocked')
      expect(response.update.basis.blockers).toEqual([
        {
          text: 'Waiting for mail access',
          task: { id: taskIds.blocker, title: BLOCKER_TITLE, status: 'in-progress' },
        },
      ])
      expect(response.meta.steps).toBe(4)
    })

    it('rejects an out-of-range blocker id in the tool input before any database read', async () => {
      script = [
        readStep(taskIds.mixed),
        submitStep({
          tone: 'blocked',
          doneIds: [taskIds.mixedDone],
          nextIds: [taskIds.mixedTodo],
          blockers: [{ text: 'Waiting for mail access', taskId: OUT_OF_RANGE_TASK_ID }],
        }),
        validMixedSubmit(),
      ]

      const response = await statusUpdate(taskIds.mixed)

      expect(response.trace[1]?.toolCalls[0]).toMatchObject({
        toolName: 'submit_status_update',
        isError: true,
        isRejectedSubmit: true,
      })
      expect(response.trace[1]?.toolCalls[0]?.output).toContain('Invalid input')
      expect(response.trace[1]?.toolCalls[0]?.output).not.toContain('Failed query')
      expect(response.update.tone).toBe('on-track')
    })

    it('rejects a blocker read by get_task in the same step as the submit', async () => {
      const readBlocker = readStep(taskIds.blocker)
      const blockedSubmit = submitStep({
        tone: 'blocked',
        doneIds: [taskIds.mixedDone],
        nextIds: [taskIds.mixedTodo],
        blockers: [{ text: 'Waiting for mail access', taskId: taskIds.blocker }],
      })
      script = [
        readStep(taskIds.mixed),
        { ...readBlocker, content: [...readBlocker.content, ...blockedSubmit.content] },
        validMixedSubmit(),
      ]

      const response = await statusUpdate(taskIds.mixed)

      expect(response.trace[1]?.toolCalls.map(({ toolName }) => toolName)).toEqual([
        'get_task',
        'submit_status_update',
      ])
      expect(response.trace[1]?.toolCalls[1]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[1]?.toolCalls[1]?.output).toContain(
        `Task ${taskIds.blocker} was not returned by get_task or search_tasks`,
      )
      expect(response.update.tone).toBe('on-track')
    })

    it('rejects a submit that comes in the same step as get_task', async () => {
      const read = readStep(taskIds.mixed)
      const submit = validMixedSubmit()
      script = [{ ...read, content: [...read.content, ...submit.content] }, validMixedSubmit()]

      const response = await statusUpdate(taskIds.mixed)

      expect(response.trace[0]?.toolCalls.map(({ toolName }) => toolName)).toEqual([
        'get_task',
        'submit_status_update',
      ])
      expect(response.trace[0]?.toolCalls[1]).toMatchObject({ isRejectedSubmit: true })
      expect(response.trace[0]?.toolCalls[1]?.output).toContain('Call get_task')
      expect(response.meta.steps).toBe(2)
    })

    it('answers 422 AGENT_FAILED with the trace when every submit is invalid', async () => {
      script = [
        readStep(taskIds.mixed),
        submitStep({ tone: 'blocked', summary: 'Blocked', doneIds: [], nextIds: [] }),
      ]

      const response = await api()
        .post('/agents/status-update')
        .send({ taskId: taskIds.mixed })
        .expect(422)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError).toMatchObject({ statusCode: 422, code: 'AGENT_FAILED' })
      expect(apiError.message).toContain(`${MAX_STEPS} steps`)
      expect(apiError.trace).toHaveLength(MAX_STEPS)
      apiError.trace?.slice(1).forEach(({ toolCalls }) => {
        expect(toolCalls[0]).toMatchObject({
          toolName: 'submit_status_update',
          isRejectedSubmit: true,
        })
      })
    })

    it.each([
      ['a rate limit', rateLimitError(), 'rate limited'],
      ['a provider error', badRequestError(), 'model call failed'],
      ['a timeout', timeoutAbortError(), 'did not answer in time'],
    ])('answers 422 AGENT_FAILED with the trace on %s', async (_case, error, message) => {
      script = [readStep(taskIds.mixed), failingStep(error)]

      const response = await api()
        .post('/agents/status-update')
        .send({ taskId: taskIds.mixed })
        .expect(422)

      const apiError = ApiErrorSchema.parse(response.body)
      expect(apiError.code).toBe('AGENT_FAILED')
      expect(apiError.message).toContain(message)
      expect(apiError.trace?.[0]?.toolCalls[0]?.toolName).toBe('get_task')
    })
  })
})
