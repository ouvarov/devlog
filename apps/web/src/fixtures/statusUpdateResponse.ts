import type { AgentMeta, AgentTraceStep, StatusUpdate, StatusUpdateResponse } from '@devlog/shared'

const GEMINI_META: AgentMeta = {
  provider: 'google',
  modelId: 'gemini-3.5-flash-lite',
  source: 'llm',
  stoppedBy: 'submitted',
  steps: 2,
  usage: { inputTokens: 2990, outputTokens: 110 },
  durationMs: 1079,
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

const submitStep = (index: number, update: StatusUpdate, doneIds: number[], nextIds: number[]) =>
  toolStep(
    index,
    'submit_status_update',
    {
      tone: update.tone,
      toneReason: update.toneReason,
      message: update.message,
      doneIds,
      nextIds,
      blockers: update.basis.blockers.map(({ text, task }) =>
        task ? { text, taskId: task.id } : { text },
      ),
    },
    '{"accepted":true,"value":{…}}',
  )

const ON_TRACK_UPDATE: StatusUpdate = {
  tone: 'on-track',
  toneReason: 'Task is active with one subtask done and the next one open.',
  message:
    '*Migrate user avatars to object storage* (on-track)\n• Done: Copy existing avatars to the bucket\n• Next: Switch the upload endpoint to signed URLs',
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
      '{"id":7,"title":"Migrate user avatars to object storage","status":"in-progress","priority":"medium","parentId":null,"ageDays":12,"staleDays":12,"openSubtasks":1,"description":"Avatars live on the app server disk; move them to a bucket behind the CDN.","parent":null,"subtasks":[{"id":13,"title":"Cop…',
    ),
    submitStep(1, ON_TRACK_UPDATE, [13], [14]),
  ],
}

const DONE_UPDATE: StatusUpdate = {
  tone: 'done',
  toneReason: 'The task Upgrade Node to 24 on staging is done.',
  message: '*Upgrade Node to 24 on staging* - done\n\n• Done: Upgrade Node to 24 on staging',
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
      '{"id":10,"title":"Upgrade Node to 24 on staging","status":"done","priority":"medium","parentId":null,"ageDays":8,"staleDays":5,"openSubtasks":0,"description":"","parent":null,"subtasks":[],"lastActivityDays":5,"isStale":false,"completedDaysAgo":5,"doneSubtasks":0}',
    ),
    submitStep(1, DONE_UPDATE, [10], []),
  ],
}

const BLOCKED_UPDATE: StatusUpdate = {
  tone: 'blocked',
  toneReason:
    'The task explicitly states it is blocked waiting for the CI pipeline for the monorepo.',
  message:
    '*Add rate limiting to the public API* (blocked)\n• Limit anonymous clients per IP and return 429 with Retry-After header.\n• Work is currently blocked by missing CI pipeline checks.\n• Waiting on task: Set up CI pipeline for the monorepo.',
  basis: {
    task: { id: 5, title: 'Add rate limiting to the public API', status: 'todo' },
    parent: null,
    done: [],
    next: [{ id: 5, title: 'Add rate limiting to the public API', status: 'todo' }],
    blockers: [
      {
        text: 'Waiting for the CI pipeline for the monorepo',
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
    usage: { inputTokens: 5808, outputTokens: 186 },
    durationMs: 3034,
  },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 5 },
      '{"id":5,"title":"Add rate limiting to the public API","status":"todo","priority":"medium","parentId":null,"ageDays":15,"staleDays":0,"openSubtasks":0,"description":"Limit anonymous clients per IP; return 429 with a Retry-After header. Blocked: waiting for the CI pipeline for the monorepo, we cannot…',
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
      '{"id":1,"title":"Set up CI pipeline for the monorepo","status":"in-progress","priority":"high","parentId":null,"ageDays":6,"staleDays":6,"openSubtasks":0,"description":"Run lint, typecheck and tests for every workspace on each pull request.","parent":null,"subtasks":[],"lastActivityDays":6,"isStale…',
    ),
    submitStep(3, BLOCKED_UPDATE, [], [5]),
  ],
}

const SUBTASK_UPDATE: StatusUpdate = {
  tone: 'at-risk',
  toneReason: 'The task is stale, having been inactive for 11 days in todo status.',
  message:
    '*Switch the upload endpoint to signed URLs* is at-risk\n• Part of the Migrate user avatars to object storage epic\n• Task is todo and has been stale for 11 days without activity\n• Priority is medium with no open subtasks\n• Epic status is in-progress with one subtask already completed',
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
      '{"id":14,"title":"Switch the upload endpoint to signed URLs","status":"todo","priority":"medium","parentId":7,"ageDays":11,"staleDays":11,"openSubtasks":0,"description":"","parent":{"id":7,"title":"Migrate user avatars to object storage"},"subtasks":[],"lastActivityDays":11,"isStale":true,"complete…',
    ),
    toolStep(
      1,
      'get_task',
      { id: 7 },
      '{"id":7,"title":"Migrate user avatars to object storage","status":"in-progress","priority":"medium","parentId":null,"ageDays":12,"staleDays":12,"openSubtasks":1,"description":"Avatars live on the app server disk; move them to a bucket behind the CDN.","parent":null,"subtasks":[{"id":13,"title":"Cop…',
    ),
    toolStep(
      2,
      'submit_status_update',
      { tone: 'at-risk', doneIds: [14], nextIds: [], blockers: [] },
      '{"accepted":false,"errors":["Task 14 is todo, not done: move it to nextIds"]}',
      true,
    ),
    submitStep(3, SUBTASK_UPDATE, [], [14]),
  ],
}

const UKRAINIAN_UPDATE: StatusUpdate = {
  tone: 'at-risk',
  toneReason: 'Завдання є застарілим і не має активності вже 7 днів',
  message:
    '*Розібратися з повільними запитами в дашборді* (at-risk)\n• Статус завдання: в процесі\n• Пріоритет: високий\n• Завдання є застарілим через відсутність активності останнього тижня\n• Потребує уваги та оновлення статусу виконання',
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
  meta: { ...GEMINI_META, usage: { inputTokens: 2660, outputTokens: 153 }, durationMs: 1500 },
  trace: [
    toolStep(
      0,
      'get_task',
      { id: 12 },
      '{"id":12,"title":"Розібратися з повільними запитами в дашборді","status":"in-progress","priority":"high","parentId":null,"ageDays":7,"staleDays":7,"openSubtasks":0,"description":"","parent":null,"subtasks":[],"lastActivityDays":7,"isStale":true,"completedDaysAgo":null,"doneSubtasks":0}',
    ),
    submitStep(1, UKRAINIAN_UPDATE, [], [12]),
  ],
}

export { BLOCKED_RESPONSE, DONE_RESPONSE, ON_TRACK_RESPONSE, SUBTASK_RESPONSE, UKRAINIAN_RESPONSE }
