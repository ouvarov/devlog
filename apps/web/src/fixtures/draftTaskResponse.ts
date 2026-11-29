import type { AgentMeta, AgentTraceStep, DraftTaskResponse } from '@devlog/shared'

const GEMINI_META: AgentMeta = {
  provider: 'google',
  modelId: 'gemini-3.5-flash-lite',
  source: 'llm',
  stoppedBy: 'submitted',
  steps: 4,
  usage: { inputTokens: 5629, outputTokens: 190 },
  durationMs: 13326,
}

const searchStep = (query: string, output: string): AgentTraceStep => ({
  index: 0,
  toolCalls: [
    {
      toolName: 'search_tasks',
      input: { query },
      output,
      isError: false,
      isRejectedSubmit: false,
    },
  ],
  finishReason: 'tool-calls',
})

const EMPTY_SEARCH_STEP = searchStep('password reset email', '{"tasks":[]}')

const NEW_RESPONSE: DraftTaskResponse = {
  kind: 'proposal',
  proposal: {
    decision: 'new',
    title: 'Fix password reset email delivery for Outlook addresses',
    description:
      'Users report that the password reset email never arrives when they sign up with an Outlook address. Check the SMTP logs and fix the sender domain.',
    priority: 'high',
    status: 'todo',
    priorityReason:
      'Users cannot reset passwords for Outlook accounts, completely blocking account access for this group.',
    reason:
      'No existing tasks match password reset email delivery issues or sender domain configuration for Outlook.',
    assumptions: [
      'The SMTP server configuration or sender domain has a misconfiguration affecting Outlook recipients.',
    ],
  },
  meta: GEMINI_META,
  trace: [EMPTY_SEARCH_STEP],
}

const CLARIFY_RESPONSE: DraftTaskResponse = {
  kind: 'clarify',
  questions: [
    'Could you specify what "the thing" refers to (e.g. a bug, a component, or a feature)?',
    'Where is this issue located or what symptoms are you seeing?',
  ],
  meta: { ...GEMINI_META, steps: 2 },
  trace: [searchStep('thing', '{"tasks":[]}')],
}

const SUBTASK_RESPONSE: DraftTaskResponse = {
  kind: 'proposal',
  proposal: {
    decision: 'subtask',
    title: 'Delete old avatar files from app server disk after bucket verification',
    description:
      'Delete the old avatar files from the app server disk once the bucket copy is verified.',
    priority: 'medium',
    status: 'todo',
    priorityReason:
      'Matches the medium priority of the parent avatar migration task and other related subtasks on the board.',
    reason:
      "This is a concrete part of the open top-level task 'Migrate user avatars to object storage' (id: 7).",
    assumptions: [
      'The old avatar files should be deleted from the app server disk only after the bucket copy is verified.',
    ],
    parent: { id: 7, title: 'Migrate user avatars to object storage' },
  },
  meta: { ...GEMINI_META, steps: 3 },
  trace: [
    searchStep(
      'avatar migration',
      '{"tasks":[{"id":7,"title":"Migrate user avatars to object storage","status":"in-progress","priority":"medium","parentId":null}]}',
    ),
  ],
}

const DUPLICATE_RESPONSE: DraftTaskResponse = {
  kind: 'proposal',
  proposal: {
    decision: 'duplicate',
    title: 'Fix flaky login e2e test',
    description:
      'The login e2e test keeps failing randomly on CI, sometimes it times out on redirect. Someone should look at it.',
    priority: 'high',
    status: 'todo',
    priorityReason: 'Matches existing high-priority task #2.',
    reason: "Task #2 'Fix flaky login e2e test' already describes this exact issue.",
    assumptions: [
      'The user is reporting the same flaky login e2e test issue that already exists on the board.',
    ],
    duplicateOf: { id: 2, title: 'Fix flaky login e2e test', status: 'todo' },
  },
  meta: GEMINI_META,
  trace: [
    searchStep(
      'login',
      '{"tasks":[{"id":2,"title":"Fix flaky login e2e test","status":"todo","priority":"high","parentId":null}]}',
    ),
  ],
}

const UKRAINIAN_RESPONSE: DraftTaskResponse = {
  kind: 'proposal',
  proposal: {
    decision: 'new',
    title: 'Додати експорт задач у CSV для звітів менеджера',
    description: 'Треба додати експорт задач у CSV, щоб менеджер міг робити звіти раз на тиждень.',
    priority: 'medium',
    status: 'todo',
    priorityReason:
      'Задачі середнього пріоритету переважають на дошці (5 штук), це важлива корисна фіча для менеджменту, але не блокуючий високий пріоритет.',
    reason:
      'На дошці немає схожих задач щодо експорту в CSV, тому це новий самостійний функціонал.',
    assumptions: ['CSV експорт повинен містити базові поля задач для звітності менеджера'],
  },
  meta: { ...GEMINI_META, steps: 2 },
  trace: [searchStep('експорт', '{"tasks":[]}')],
}

export {
  CLARIFY_RESPONSE,
  DUPLICATE_RESPONSE,
  EMPTY_SEARCH_STEP,
  NEW_RESPONSE,
  SUBTASK_RESPONSE,
  UKRAINIAN_RESPONSE,
}
