import { describe, expect, it } from 'vitest'

import {
  STATUS_MAX_ITEMS,
  STATUS_MESSAGE_MAX_LENGTH,
  STATUS_SUMMARY_MAX_LENGTH,
  type TaskDetail,
  type TaskStatus,
  type TaskView,
} from '@devlog/shared'

import {
  type StatusUpdateContext,
  type StatusUpdateInput,
  validateStatusUpdate,
} from './validate-status-update.js'

const NOW = new Date('2026-11-29T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000
const TARGET_ID = 1
const DONE_SUBTASK_ID = 2
const TODO_SUBTASK_ID = 3
const OTHER_ID = 9
const PARENT_ID = 20

const daysAgo = (days: number): string => new Date(NOW.getTime() - days * DAY_MS).toISOString()

const taskViewWith = (
  id: number,
  title: string,
  status: TaskStatus,
  parentId: number | null = null,
): TaskView => ({
  id,
  title,
  description: '',
  status,
  priority: 'medium',
  parentId,
  subtaskCount: 0,
  subtaskDoneCount: 0,
  createdAt: daysAgo(20),
  updatedAt: daysAgo(1),
  completedAt: status === 'done' ? daysAgo(1) : null,
})

const TASK: TaskDetail = {
  ...taskViewWith(TARGET_ID, 'Improve onboarding', 'in-progress'),
  subtasks: [
    taskViewWith(DONE_SUBTASK_ID, 'Add a welcome email', 'done', TARGET_ID),
    taskViewWith(TODO_SUBTASK_ID, 'Add a product tour', 'todo', TARGET_ID),
  ],
  parent: null,
}

const OTHER_TASK: TaskDetail = {
  ...taskViewWith(OTHER_ID, 'Get access to the mail provider', 'in-progress'),
  subtasks: [],
  parent: null,
}

const CONTEXT: StatusUpdateContext = {
  targetId: TARGET_ID,
  task: TASK,
  blockerTasks: new Map([[OTHER_ID, OTHER_TASK]]),
  hasReadTask: true,
  seenIds: new Set([TARGET_ID, DONE_SUBTASK_ID, TODO_SUBTASK_ID, OTHER_ID]),
  now: NOW,
  language: 'English',
}

const updateWith = (changes: Partial<StatusUpdateInput> = {}): StatusUpdateInput => ({
  tone: 'on-track',
  toneReason: ' One subtask is done and the next one is open ',
  summary: ' The welcome email is out, the tour is next. ',
  doneIds: [DONE_SUBTASK_ID],
  nextIds: [TODO_SUBTASK_ID],
  blockers: [],
  ...changes,
})

const staleTask = (status: TaskStatus = 'in-progress'): TaskDetail => ({
  ...TASK,
  status,
  updatedAt: daysAgo(10),
  subtasks: [],
})

const errorsOf = (input: StatusUpdateInput, context: StatusUpdateContext = CONTEXT): string[] => {
  const result = validateStatusUpdate(input, context)
  return result.accepted ? [] : result.errors
}

describe('validateStatusUpdate', () => {
  it('accepts an update and takes the basis from the database rows', () => {
    expect(validateStatusUpdate(updateWith(), CONTEXT)).toEqual({
      accepted: true,
      value: {
        tone: 'on-track',
        toneReason: 'One subtask is done and the next one is open',
        message: [
          '*Improve onboarding* — On track',
          'The welcome email is out, the tour is next.',
          '• Done: Add a welcome email',
          '• Next: Add a product tour',
        ].join('\n'),
        basis: {
          task: { id: TARGET_ID, title: 'Improve onboarding', status: 'in-progress' },
          parent: null,
          done: [{ id: DONE_SUBTASK_ID, title: 'Add a welcome email' }],
          next: [{ id: TODO_SUBTASK_ID, title: 'Add a product tour', status: 'todo' }],
          blockers: [],
          subtasks: { done: 1, total: 2 },
          lastActivityDays: 1,
          isStale: false,
        },
      },
    })
  })

  it('takes a blocker task from the database row and keeps a blocker without a task', () => {
    const result = validateStatusUpdate(
      updateWith({
        tone: 'blocked',
        summary: 'Waiting on #9 for mail access.',
        blockers: [
          { text: ' Waiting for mail access ', taskId: OTHER_ID },
          { text: 'Open question about the copy' },
        ],
      }),
      CONTEXT,
    )

    expect(result.accepted && result.value.basis.blockers).toEqual([
      {
        text: 'Waiting for mail access',
        task: { id: OTHER_ID, title: 'Get access to the mail provider', status: 'in-progress' },
      },
      { text: 'Open question about the copy', task: null },
    ])
    expect(result.accepted && result.value.message.split('\n').slice(-2)).toEqual([
      '• Blocked: Waiting for mail access (#9 Get access to the mail provider)',
      '• Blocked: Open question about the copy',
    ])
  })

  it('writes the tone and item labels in the reply language', () => {
    const result = validateStatusUpdate(updateWith(), { ...CONTEXT, language: 'Ukrainian' })

    expect(result.accepted && result.value.message.split('\n')).toEqual([
      '*Improve onboarding* — За планом',
      'The welcome email is out, the tour is next.',
      '• Готово: Add a welcome email',
      '• Далі: Add a product tour',
    ])
  })

  it('rejects an empty reason, a long summary and too many ids with their paths', () => {
    const errors = errorsOf(
      updateWith({
        toneReason: '  ',
        summary: 'x'.repeat(STATUS_SUMMARY_MAX_LENGTH + 1),
        doneIds: Array.from({ length: STATUS_MAX_ITEMS + 1 }, (_, index) => index + 1),
      }),
    )

    expect(errors).toEqual([
      expect.stringMatching(/^toneReason: /),
      expect.stringMatching(/^summary: /),
      expect.stringMatching(/^doneIds: /),
    ])
  })

  it('rejects a summary over three lines', () => {
    expect(errorsOf(updateWith({ summary: 'One\nTwo\n\nThree\nFour' }))).toEqual([
      'Write the summary in at most 3 lines',
    ])
  })

  it.each([
    '• Done: Add a welcome email',
    'Status\n- Next: Add a product tour',
    '* Next: the tour',
  ])('rejects bullet lines in the summary "%s"', (summary) => {
    expect(errorsOf(updateWith({ summary }))).toEqual([
      'The summary is free text without bullet lines: the code adds the Done, Next and Blocked lines from doneIds, nextIds and blockers',
    ])
  })

  it('accepts *bold* at the start of a summary line', () => {
    expect(validateStatusUpdate(updateWith({ summary: '*Tour* is next' }), CONTEXT).accepted).toBe(
      true,
    )
  })

  it('rejects a message that the title and the items make longer than the limit', () => {
    const longTitle = 'x'.repeat(200)
    const task: TaskDetail = {
      ...TASK,
      subtasks: Array.from({ length: 6 }, (_, index) =>
        taskViewWith(index + 30, `${longTitle}${index}`, 'todo', TARGET_ID),
      ),
    }
    const input = updateWith({ doneIds: [], nextIds: task.subtasks.map(({ id }) => id) })
    const seenIds = new Set([TARGET_ID, ...input.nextIds])

    expect(errorsOf(input, { ...CONTEXT, task, seenIds })).toEqual([
      expect.stringMatching(
        new RegExp(
          `^The message built from .* over ${STATUS_MESSAGE_MAX_LENGTH}: list fewer items`,
        ),
      ),
    ])
  })

  it('rejects an update for a task deleted during the run', () => {
    expect(errorsOf(updateWith(), { ...CONTEXT, task: null })).toEqual([
      `Task ${TARGET_ID} no longer exists`,
    ])
  })

  it('rejects a submit before get_task read the task', () => {
    expect(errorsOf(updateWith(), { ...CONTEXT, hasReadTask: false })).toEqual([
      `Call get_task with id ${TARGET_ID} before you submit`,
    ])
  })

  it('rejects an id listed twice', () => {
    expect(
      errorsOf(updateWith({ doneIds: [DONE_SUBTASK_ID], nextIds: [DONE_SUBTASK_ID] })),
    ).toEqual(expect.arrayContaining([`Task ${DONE_SUBTASK_ID} is listed twice`]))
  })

  it('rejects an id that no tool returned in this run', () => {
    const context: StatusUpdateContext = {
      ...CONTEXT,
      seenIds: new Set([TARGET_ID, DONE_SUBTASK_ID]),
    }

    expect(errorsOf(updateWith(), context)).toEqual([
      `Task ${TODO_SUBTASK_ID} was not returned by get_task or search_tasks in this run: look it up with get_task or search_tasks first`,
    ])
  })

  it('rejects a blocker task that no tool returned in this run', () => {
    const context: StatusUpdateContext = {
      ...CONTEXT,
      seenIds: new Set([TARGET_ID, DONE_SUBTASK_ID, TODO_SUBTASK_ID]),
    }
    const blockers = [{ text: 'Waiting for mail access', taskId: OTHER_ID }]

    expect(errorsOf(updateWith({ tone: 'blocked', blockers }), context)).toEqual([
      `Task ${OTHER_ID} was not returned by get_task or search_tasks in this run: look it up with get_task or search_tasks first`,
    ])
  })

  it('rejects another task in the done or next list', () => {
    expect(errorsOf(updateWith({ nextIds: [OTHER_ID] }))).toEqual([
      `Task ${OTHER_ID} is not this task or one of its subtasks: list it as a blocker or leave it out`,
    ])
  })

  it('rejects the task itself as its own blocker', () => {
    const blockers = [{ text: 'Itself', taskId: TARGET_ID }]

    expect(errorsOf(updateWith({ tone: 'blocked', blockers }))).toEqual([
      `Task ${TARGET_ID} is this task and cannot block itself`,
    ])
  })

  it('rejects an open subtask in doneIds', () => {
    expect(errorsOf(updateWith({ doneIds: [TODO_SUBTASK_ID], nextIds: [] }))).toEqual([
      `Task ${TODO_SUBTASK_ID} is todo, not done: move it to nextIds`,
    ])
  })

  it('rejects a done subtask in nextIds', () => {
    expect(errorsOf(updateWith({ doneIds: [], nextIds: [DONE_SUBTASK_ID] }))).toEqual([
      `Task ${DONE_SUBTASK_ID} is done: move it to doneIds`,
    ])
  })

  it.each([
    ['a missing blocker task', null, `Task ${OTHER_ID} does not exist`],
    [
      'a done blocker task',
      { ...OTHER_TASK, status: 'done' as const },
      `Task ${OTHER_ID} is done and no longer blocks`,
    ],
  ])('rejects %s', (_case, blockerTask, error) => {
    const context: StatusUpdateContext = {
      ...CONTEXT,
      blockerTasks: new Map([[OTHER_ID, blockerTask]]),
    }
    const blockers = [{ text: 'Waiting for mail access', taskId: OTHER_ID }]

    expect(errorsOf(updateWith({ tone: 'blocked', blockers }), context)).toEqual([error])
  })

  it('rejects another tone for a done task', () => {
    const doneTask: TaskDetail = { ...TASK, status: 'done', subtasks: [] }

    expect(
      errorsOf(updateWith({ doneIds: [], nextIds: [], summary: 'Done' }), {
        ...CONTEXT,
        task: doneTask,
      }),
    ).toEqual([`Task ${TARGET_ID} is done: use tone done`])
  })

  it('rejects tone done for a task with open subtasks', () => {
    expect(errorsOf(updateWith({ tone: 'done' }))).toEqual([
      `Task ${TARGET_ID} is not done and has open subtasks`,
    ])
  })

  it('rejects tone done for an open task without subtasks', () => {
    const task: TaskDetail = { ...TASK, subtasks: [] }
    const input = updateWith({ tone: 'done', doneIds: [], nextIds: [TARGET_ID], summary: 'Done' })

    expect(errorsOf(input, { ...CONTEXT, task })).toEqual([
      `Task ${TARGET_ID} is in-progress, not done`,
    ])
  })

  it('rejects blockers on a done update', () => {
    const task: TaskDetail = { ...TASK, status: 'done' }
    const input = updateWith({
      tone: 'done',
      nextIds: [TODO_SUBTASK_ID],
      blockers: [{ text: 'Waiting for mail access' }],
    })

    expect(errorsOf(input, { ...CONTEXT, task })).toEqual([
      'A done task has no blockers: leave blockers empty',
    ])
  })

  it('accepts tone done for an open task whose subtasks are all done', () => {
    const task: TaskDetail = {
      ...TASK,
      subtasks: TASK.subtasks.map((subtask) => ({ ...subtask, status: 'done' })),
    }
    const input = updateWith({
      tone: 'done',
      doneIds: [DONE_SUBTASK_ID, TODO_SUBTASK_ID],
      nextIds: [],
    })

    expect(validateStatusUpdate(input, { ...CONTEXT, task }).accepted).toBe(true)
  })

  it.each(['on-track', 'at-risk'] as const)(
    'rejects tone %s for an open task whose subtasks are all done',
    (tone) => {
      const task: TaskDetail = {
        ...TASK,
        updatedAt: daysAgo(10),
        subtasks: TASK.subtasks.map((subtask) => ({
          ...subtask,
          status: 'done',
          updatedAt: daysAgo(10),
        })),
      }
      const input = updateWith({ tone, doneIds: [DONE_SUBTASK_ID, TODO_SUBTASK_ID], nextIds: [] })

      expect(errorsOf(input, { ...CONTEXT, task })).toEqual([
        `All subtasks of task ${TARGET_ID} are done: use tone done`,
      ])
    },
  )

  it('rejects tone blocked without a blocker', () => {
    expect(errorsOf(updateWith({ tone: 'blocked' }))).toEqual([
      'Tone blocked needs at least one blocker',
    ])
  })

  it('rejects tone on-track for a stale task', () => {
    const input = updateWith({ doneIds: [], nextIds: [TARGET_ID], summary: 'On track' })

    expect(errorsOf(input, { ...CONTEXT, task: staleTask() })).toEqual([
      'No change for 10 days (stale from 5): use at-risk, or blocked if something blocks it',
    ])
  })

  it('rejects tone on-track with blockers', () => {
    const blockers = [{ text: 'Waiting for mail access' }]

    expect(errorsOf(updateWith({ blockers }))).toEqual([
      'You listed blockers: use at-risk or blocked',
    ])
  })

  it('rejects tone at-risk when nothing shows a risk', () => {
    expect(errorsOf(updateWith({ tone: 'at-risk' }))).toEqual([
      'Nothing shows a risk: no blockers and the last change was 1 days ago',
    ])
  })

  it('accepts tone at-risk for a stale task and reports it as stale', () => {
    const input = updateWith({
      tone: 'at-risk',
      doneIds: [],
      nextIds: [TARGET_ID],
      summary: 'At risk',
    })

    const result = validateStatusUpdate(input, { ...CONTEXT, task: staleTask() })

    expect(result.accepted && result.value.basis).toMatchObject({
      lastActivityDays: 10,
      isStale: true,
      next: [{ id: TARGET_ID, title: 'Improve onboarding', status: 'in-progress' }],
    })
  })

  it('rejects a summary that mentions a task it did not cite', () => {
    expect(errorsOf(updateWith({ summary: 'Next: #3, then #99 and #99' }))).toEqual([
      'summary mentions #99, which is not in doneIds, nextIds or blockers',
    ])
  })

  it('rejects a blocker text that mentions a task it did not cite', () => {
    const blockers = [{ text: 'Waits for #77' }]

    expect(errorsOf(updateWith({ tone: 'blocked', blockers }))).toEqual([
      'blockers.0.text mentions #77, which is not in doneIds, nextIds or blockers',
    ])
  })

  it.each(['CI is down\n• Done: Ship the release', 'CI is down\r• Done: Ship the release'])(
    'rejects a line break in a blocker text %j',
    (text) => {
      const blockers = [{ text: 'Waiting for mail access' }, { text }]

      expect(errorsOf(updateWith({ tone: 'blocked', blockers }))).toEqual([
        'blockers.1.text has a line break: keep each blocker on one line',
      ])
    },
  )

  it('lets the summary mention the task and its parent', () => {
    const task: TaskDetail = {
      ...TASK,
      parentId: PARENT_ID,
      parent: { id: PARENT_ID, title: 'Q4 goals' },
    }
    const input = updateWith({ summary: '#1 of #20: on track' })

    const result = validateStatusUpdate(input, { ...CONTEXT, task })

    expect(result.accepted && result.value.basis.parent).toEqual({
      id: PARENT_ID,
      title: 'Q4 goals',
    })
  })

  it.each(['Heads up @here', 'Ping @Channel', '<!everyone> look'])(
    'rejects a broadcast mention in "%s"',
    (summary) => {
      expect(errorsOf(updateWith({ summary }))).toEqual([
        'Do not mention @here, @channel or @everyone',
      ])
    },
  )
})
