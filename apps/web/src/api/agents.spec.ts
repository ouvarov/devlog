import { afterEach, describe, expect, it, vi } from 'vitest'

import { DUPLICATE_RESPONSE, SUBTASK_RESPONSE } from '@/fixtures/draftTaskResponse'
import { PRIORITIZE_RESPONSE } from '@/fixtures/prioritizeResponse'
import { BLOCKED_RESPONSE } from '@/fixtures/statusUpdateResponse'

import { runDraftTask, runPrioritize, runStatusUpdate } from './agents'
import { ApiRequestError } from './client'

const respondWith = (body: unknown, status: number) =>
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )

const catchError = async (request: Promise<unknown>): Promise<ApiRequestError> => {
  const error = await request.catch((caught: unknown) => caught)
  if (!(error instanceof ApiRequestError)) throw new Error('Expected an ApiRequestError')
  return error
}

describe('runPrioritize', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns a response that matches the shared schema', async () => {
    respondWith(PRIORITIZE_RESPONSE, 200)

    await expect(runPrioritize()).resolves.toEqual(PRIORITIZE_RESPONSE)
  })

  it('rejects a response with a field the schema does not know', async () => {
    respondWith({ ...PRIORITIZE_RESPONSE, extra: true }, 200)

    const error = await catchError(runPrioritize())

    expect(error.message).toBe('The API sent a response the app does not understand.')
  })

  it('turns a 503 without an LLM into a readable error', async () => {
    respondWith(
      {
        statusCode: 503,
        code: 'LLM_NOT_CONFIGURED',
        message: 'No LLM is configured: set GOOGLE_GENERATIVE_AI_API_KEY or LLM_PROVIDER=mock',
      },
      503,
    )

    const error = await catchError(runPrioritize())

    expect(error).toMatchObject({ status: 503, code: 'LLM_NOT_CONFIGURED' })
    expect(error.message).toContain('GOOGLE_GENERATIVE_AI_API_KEY')
  })
})

describe('runDraftTask', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts the request and returns a proposal that matches the shared schema', async () => {
    respondWith(SUBTASK_RESPONSE, 200)

    await expect(runDraftTask({ text: 'Delete old avatar files' })).resolves.toEqual(
      SUBTASK_RESPONSE,
    )

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? []
    expect(url).toMatch(/\/agents\/draft-task$/)
    expect(init).toMatchObject({ method: 'POST', body: '{"text":"Delete old avatar files"}' })
  })

  it('rejects a duplicate without the task it duplicates', async () => {
    if (DUPLICATE_RESPONSE.kind !== 'proposal') throw new Error('Expected a proposal')
    const proposal = { ...DUPLICATE_RESPONSE.proposal, duplicateOf: undefined }
    respondWith({ ...DUPLICATE_RESPONSE, proposal }, 200)

    const error = await catchError(runDraftTask({ text: 'Flaky login' }))

    expect(error.message).toBe('The API sent a response the app does not understand.')
  })
})

describe('runStatusUpdate', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts the task id and returns an update that matches the shared schema', async () => {
    respondWith(BLOCKED_RESPONSE, 200)

    await expect(runStatusUpdate({ taskId: 5 })).resolves.toEqual(BLOCKED_RESPONSE)

    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? []
    expect(url).toMatch(/\/agents\/status-update$/)
    expect(init).toMatchObject({ method: 'POST', body: '{"taskId":5}' })
  })

  it('rejects an update with a tone the schema does not know', async () => {
    respondWith({ ...BLOCKED_RESPONSE, update: { ...BLOCKED_RESPONSE.update, tone: 'great' } }, 200)

    const error = await catchError(runStatusUpdate({ taskId: 5 }))

    expect(error.message).toBe('The API sent a response the app does not understand.')
  })

  it('keeps the trace of a run that ended without a valid update', async () => {
    const trace = BLOCKED_RESPONSE.trace.slice(0, 2)
    respondWith(
      {
        statusCode: 422,
        code: 'AGENT_FAILED',
        message: 'The agent did not submit a valid update in 6 steps',
        trace,
      },
      422,
    )

    const error = await catchError(runStatusUpdate({ taskId: 5 }))

    expect(error).toMatchObject({ status: 422, code: 'AGENT_FAILED', trace })
  })
})
