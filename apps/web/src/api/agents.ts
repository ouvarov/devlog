import {
  type AgentsInfo,
  AgentsInfoSchema,
  type DecomposeRequest,
  type DecomposeResponse,
  DecomposeResponseSchema,
  type DraftTaskRequest,
  type DraftTaskResponse,
  DraftTaskResponseSchema,
  type PrioritizeResponse,
  PrioritizeResponseSchema,
  type StatusUpdateRequest,
  type StatusUpdateResponse,
  StatusUpdateResponseSchema,
} from '@devlog/shared'

import { jsonBody, requestJson } from './client'

const getAgentsInfo = (signal?: AbortSignal): Promise<AgentsInfo> =>
  requestJson('/agents', AgentsInfoSchema, { signal })

const runPrioritize = (): Promise<PrioritizeResponse> =>
  requestJson('/agents/prioritize', PrioritizeResponseSchema, { method: 'POST', ...jsonBody({}) })

const runDecompose = (
  request: DecomposeRequest,
  signal?: AbortSignal,
): Promise<DecomposeResponse> =>
  requestJson('/agents/decompose', DecomposeResponseSchema, {
    method: 'POST',
    signal,
    ...jsonBody(request),
  })

const runDraftTask = (
  request: DraftTaskRequest,
  signal?: AbortSignal,
): Promise<DraftTaskResponse> =>
  requestJson('/agents/draft-task', DraftTaskResponseSchema, {
    method: 'POST',
    signal,
    ...jsonBody(request),
  })

const runStatusUpdate = (
  request: StatusUpdateRequest,
  signal?: AbortSignal,
): Promise<StatusUpdateResponse> =>
  requestJson('/agents/status-update', StatusUpdateResponseSchema, {
    method: 'POST',
    signal,
    ...jsonBody(request),
  })

export { getAgentsInfo, runDecompose, runDraftTask, runPrioritize, runStatusUpdate }
