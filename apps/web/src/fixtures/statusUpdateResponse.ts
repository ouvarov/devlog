import type { AgentMeta, AgentTraceStep, StatusUpdate, StatusUpdateResponse } from '@devlog/shared'

const GEMINI_META: AgentMeta = {
  provider: 'google',
  modelId: 'gemini-3.5-flash-lite',
  source: 'llm',
  stoppedBy: 'submitted',
  steps: 2,
  usage: { inputTokens: 2836, outputTokens: 114 },
  durationMs: 1700,
}

const toolStep = (
  index: number,
  toolName: string,
  input: Record<string, unknown>,
  output: string,
  isRejectedSubmit = false,
): AgentTraceStep => ({
  index,
  toolCalls: [{ toolName, input, output, isError: false, isRejectedSubmit }],
  finishReason: 'tool-calls',
})

const submitInput = (update: StatusUpdate, summary: string) => ({
  tone: update.tone,
  toneReason: update.toneReason,
  summary,
  doneIds: update.basis.done.map(({ id }) => id),
  nextIds: update.basis.next.map(({ id }) => id),
  blockers: update.basis.blockers.map(({ text, task }) =>
    task ? { text, taskId: task.id } : { text },
  ),
})

const submitStep = (index: number, update: StatusUpdate, summary: string) =>
  toolStep(
    index,
    'submit_status_update',
    submitInput(update, summary),
    '{"accepted":true,"value":{…}}',
  )

const ON_TRACK_SUMMARY =
  'Moving user avatars from the app server disk to object storage behind a CDN. Copying existing avatars to the bucket is complete. Next, we will switch the upload endpoint to signed URLs.'

const ON_TRACK_UPDATE: StatusUpdate = {
  tone: 'on-track',
  toneReason: 'Task is actively progressing with one subtask done and the next one queued up.',
  message: `*Migrate user avatars to object storage* — On track\n${ON_TRACK_SUMMARY}\n• Done: Copy existing avatars to the bucket\n• Next: Switch the upload endpoint to signed URLs`,
  basis: {
    task: { id: 7, title: 'Migrate user avatars to object storage', status: 'in-progress' },
    parent: null,
    done: [{ id: 13, title: 'Copy existing avatars to the bucket' }],
    next: [{ id: 14, title: 'Switch the upload endpoint to signed URLs', status: 'todo' }],
    blockers: [],
    subtasks: { done: 1, total: 2 },
    lastActivityDays: 1,
    isStale: false,
  },
}

const ON_TRACK_RESPONSE: StatusUpdateResponse = {
  update: ON_TRACK_UPDATE,
  meta: GEMINI_META,
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 7 },
      '{"id":7,"title":"Migrate user avatars to object storage","status":"in-progress","priority":"medium","parentId":null,"openSubtasks":1,"description":"Avatars live on the app server disk; move them to a bucket behind the CDN.","parent":null,"subtasks":[{"id":13,"title":"Copy existing avatars to the bu…',
    ),
    submitStep(1, ON_TRACK_UPDATE, ON_TRACK_SUMMARY),
  ],
}

const DONE_SUMMARY = 'Node 24 is running on staging.'

const DONE_UPDATE: StatusUpdate = {
  tone: 'done',
  toneReason: 'The task Upgrade Node to 24 on staging is done.',
  message: `*Upgrade Node to 24 on staging* — Done\n${DONE_SUMMARY}\n• Done: Upgrade Node to 24 on staging`,
  basis: {
    task: { id: 10, title: 'Upgrade Node to 24 on staging', status: 'done' },
    parent: null,
    done: [{ id: 10, title: 'Upgrade Node to 24 on staging' }],
    next: [],
    blockers: [],
    subtasks: { done: 0, total: 0 },
    lastActivityDays: 5,
    isStale: false,
  },
}

const DONE_RESPONSE: StatusUpdateResponse = {
  update: DONE_UPDATE,
  meta: { ...GEMINI_META, usage: { inputTokens: 2881, outputTokens: 95 }, durationMs: 1805 },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 10 },
      '{"id":10,"title":"Upgrade Node to 24 on staging","status":"done","priority":"medium","parentId":null,"openSubtasks":0,"description":"","parent":null,"subtasks":[],"lastActivityDays":5,"isStale":false,"completedDaysAgo":5,"doneSubtasks":0}',
    ),
    submitStep(1, DONE_UPDATE, DONE_SUMMARY),
  ],
}

const BLOCKED_SUMMARY =
  'Rate limiting needs to limit anonymous clients per IP and return 429 with a Retry-After header. The work is currently blocked by the CI pipeline setup.'

const BLOCKED_UPDATE: StatusUpdate = {
  tone: 'blocked',
  toneReason:
    'The task is blocked by the ongoing CI pipeline setup for the monorepo, which is required before shipping.',
  message: `*Add rate limiting to the public API* — Blocked\n${BLOCKED_SUMMARY}\n• Next: Add rate limiting to the public API\n• Blocked: Waiting for the CI pipeline for the monorepo, cannot ship without CI checks (#1 Set up CI pipeline for the monorepo)`,
  basis: {
    task: { id: 5, title: 'Add rate limiting to the public API', status: 'todo' },
    parent: null,
    done: [],
    next: [{ id: 5, title: 'Add rate limiting to the public API', status: 'todo' }],
    blockers: [
      {
        text: 'Waiting for the CI pipeline for the monorepo, cannot ship without CI checks',
        task: { id: 1, title: 'Set up CI pipeline for the monorepo', status: 'in-progress' },
      },
    ],
    subtasks: { done: 0, total: 0 },
    lastActivityDays: 0,
    isStale: false,
  },
}

const BLOCKED_RESPONSE: StatusUpdateResponse = {
  update: BLOCKED_UPDATE,
  meta: {
    ...GEMINI_META,
    steps: 4,
    usage: { inputTokens: 6005, outputTokens: 170 },
    durationMs: 2791,
  },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 5 },
      '{"id":5,"title":"Add rate limiting to the public API","status":"todo","priority":"medium","parentId":null,"openSubtasks":0,"description":"Limit anonymous clients per IP; return 429 with a Retry-After header. Blocked: waiting for the CI pipeline for the monorepo, we cannot ship it without CI checks.…',
    ),
    toolStep(
      1,
      'search_tasks',
      { query: 'CI pipeline monorepo' },
      '{"tasks":[{"id":1,"title":"Set up CI pipeline for the monorepo","status":"in-progress","priority":"high","parentId":null},{"id":5,"title":"Add rate limiting to the public API","status":"todo","priority":"medium","parentId":null}]}',
    ),
    toolStep(
      2,
      'get_task',
      { id: 1 },
      '{"id":1,"title":"Set up CI pipeline for the monorepo","status":"in-progress","priority":"high","parentId":null,"openSubtasks":0,"description":"Run lint, typecheck and tests for every workspace on each pull request.","parent":null,"subtasks":[],"lastActivityDays":6,"isStale":true,"completedDaysAgo":…',
    ),
    submitStep(3, BLOCKED_UPDATE, BLOCKED_SUMMARY),
  ],
}

const SUBTASK_SUMMARY =
  'Part of Migrate user avatars to object storage. Nothing has changed on this subtask for 11 days.'

const SUBTASK_UPDATE: StatusUpdate = {
  tone: 'at-risk',
  toneReason: 'The task is stale, having been inactive for 11 days in todo status.',
  message: `*Switch the upload endpoint to signed URLs* — At risk\n${SUBTASK_SUMMARY}\n• Next: Switch the upload endpoint to signed URLs`,
  basis: {
    task: { id: 14, title: 'Switch the upload endpoint to signed URLs', status: 'todo' },
    parent: { id: 7, title: 'Migrate user avatars to object storage' },
    done: [],
    next: [{ id: 14, title: 'Switch the upload endpoint to signed URLs', status: 'todo' }],
    blockers: [],
    subtasks: { done: 0, total: 0 },
    lastActivityDays: 11,
    isStale: true,
  },
}

const SUBTASK_RESPONSE: StatusUpdateResponse = {
  update: SUBTASK_UPDATE,
  meta: {
    ...GEMINI_META,
    steps: 4,
    usage: { inputTokens: 6078, outputTokens: 283 },
    durationMs: 3093,
  },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 14 },
      '{"id":14,"title":"Switch the upload endpoint to signed URLs","status":"todo","priority":"medium","parentId":7,"openSubtasks":0,"description":"","parent":{"id":7,"title":"Migrate user avatars to object storage"},"subtasks":[],"lastActivityDays":11,"isStale":true,"complete…',
    ),
    toolStep(
      1,
      'get_task',
      { id: 7 },
      '{"id":7,"title":"Migrate user avatars to object storage","status":"in-progress","priority":"medium","parentId":null,"openSubtasks":1,"description":"Avatars live on the app server disk; move them to a bucket behind the CDN.","parent":null,"subtasks":[{"id":13,"title":"Cop…',
    ),
    toolStep(
      2,
      'submit_status_update',
      { ...submitInput(SUBTASK_UPDATE, SUBTASK_SUMMARY), doneIds: [14], nextIds: [] },
      '{"accepted":false,"errors":["Task 14 is todo, not done: move it to nextIds"]}',
      true,
    ),
    submitStep(3, SUBTASK_UPDATE, SUBTASK_SUMMARY),
  ],
}

const UKRAINIAN_SUMMARY =
  'Робота над повільними запитами в дашборді триває, але завдання не оновлювалося останні 7 днів. Продовжуємо аналіз та оптимізацію запитів.'

const UKRAINIAN_UPDATE: StatusUpdate = {
  tone: 'at-risk',
  toneReason: 'Завдання застаріло та не оновлювалося останні 7 днів.',
  message: `*Розібратися з повільними запитами в дашборді* — Під загрозою\n${UKRAINIAN_SUMMARY}\n• Далі: Розібратися з повільними запитами в дашборді`,
  basis: {
    task: { id: 12, title: 'Розібратися з повільними запитами в дашборді', status: 'in-progress' },
    parent: null,
    done: [],
    next: [
      { id: 12, title: 'Розібратися з повільними запитами в дашборді', status: 'in-progress' },
    ],
    blockers: [],
    subtasks: { done: 0, total: 0 },
    lastActivityDays: 7,
    isStale: true,
  },
}

const UKRAINIAN_RESPONSE: StatusUpdateResponse = {
  update: UKRAINIAN_UPDATE,
  meta: { ...GEMINI_META, usage: { inputTokens: 2771, outputTokens: 124 }, durationMs: 1440 },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 12 },
      '{"id":12,"title":"Розібратися з повільними запитами в дашборді","status":"in-progress","priority":"high","parentId":null,"openSubtasks":0,"description":"","parent":null,"subtasks":[],"lastActivityDays":7,"isStale":true,"completedDaysAgo":null,"doneSubtasks":0}',
    ),
    submitStep(1, UKRAINIAN_UPDATE, UKRAINIAN_SUMMARY),
  ],
}

export { BLOCKED_RESPONSE, DONE_RESPONSE, ON_TRACK_RESPONSE, SUBTASK_RESPONSE, UKRAINIAN_RESPONSE }
