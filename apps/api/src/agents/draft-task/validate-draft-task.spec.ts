import { describe, expect, it } from 'vitest'

import { DRAFT_REASON_MAX_LENGTH, type TaskDetail, type TaskView } from '@devlog/shared'

import {
  type DraftTaskContext,
  type DraftTaskInput,
  type SeenTask,
  validateDraftTask,
} from './validate-draft-task.js'

const CREATED_AT = '2026-11-20T10:00:00.000Z'
const PARENT_ID = 3
const SUBTASK_ID = 4

const taskViewWith = (id: number, title: string, parentId: number | null): TaskView => ({
  id,
  title,
  description: '',
  status: 'todo',
  priority: 'medium',
  parentId,
  subtaskCount: 0,
  subtaskDoneCount: 0,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  completedAt: null,
})

const PARENT: TaskDetail = {
  ...taskViewWith(PARENT_ID, 'Improve onboarding', null),
  subtasks: [taskViewWith(SUBTASK_ID, 'Add a welcome email', PARENT_ID)],
  parent: null,
}

const SUBTASK: TaskDetail = {
  ...taskViewWith(SUBTASK_ID, 'Add a welcome email', PARENT_ID),
  subtasks: [],
  parent: { id: PARENT_ID, title: 'Improve onboarding' },
}

const MISSING_TASK_ID = 99

const seenTaskOf = ({ title, status, parentId }: TaskDetail): SeenTask => ({
  title,
  status,
  parentId,
})

const CONTEXT: DraftTaskContext = {
  mode: 'may-ask',
  hasSearched: true,
  related: null,
  seenTasks: new Map<number, SeenTask>([
    [PARENT_ID, seenTaskOf(PARENT)],
    [SUBTASK_ID, seenTaskOf(SUBTASK)],
    [MISSING_TASK_ID, { title: 'Deleted after the search', status: 'todo', parentId: null }],
  ]),
}

const draftWith = (changes: Partial<DraftTaskInput> = {}): DraftTaskInput => ({
  decision: 'new',
  title: '  Add a dark theme ',
  priority: 'low',
  priorityReason: 'Nothing on the board depends on it',
  reason: 'No task covers themes',
  assumptions: [],
  ...changes,
})

const errorsOf = (input: DraftTaskInput, context: DraftTaskContext): string[] => {
  const result = validateDraftTask(input, context)
  return result.accepted ? [] : result.errors
}

describe('validateDraftTask', () => {
  it('accepts a new task, trims the title and defaults the status to todo', () => {
    expect(validateDraftTask(draftWith(), CONTEXT)).toEqual({
      accepted: true,
      value: {
        decision: 'new',
        title: 'Add a dark theme',
        priority: 'low',
        status: 'todo',
        priorityReason: 'Nothing on the board depends on it',
        reason: 'No task covers themes',
        assumptions: [],
      },
    })
  })

  it('takes the parent of a subtask from the database row', () => {
    const result = validateDraftTask(
      draftWith({ decision: 'subtask', parentId: PARENT_ID, status: 'in-progress' }),
      { ...CONTEXT, related: PARENT },
    )

    expect(result.accepted && result.value).toMatchObject({
      decision: 'subtask',
      status: 'in-progress',
      parent: { id: PARENT_ID, title: 'Improve onboarding' },
    })
  })

  it('takes the duplicate from the database row, done or not', () => {
    const doneTask: TaskDetail = { ...SUBTASK, status: 'done' }

    const result = validateDraftTask(
      draftWith({ decision: 'duplicate', duplicateOfId: SUBTASK_ID }),
      { ...CONTEXT, related: doneTask },
    )

    expect(result.accepted && result.value).toMatchObject({
      decision: 'duplicate',
      duplicateOf: { id: SUBTASK_ID, title: 'Add a welcome email', status: 'done' },
    })
  })

  it.each([
    ['a subtask without parentId', { decision: 'subtask' }, 'Decision subtask needs parentId'],
    [
      'a duplicate without duplicateOfId',
      { decision: 'duplicate' },
      'Decision duplicate needs duplicateOfId',
    ],
    ['a new task with parentId', { parentId: PARENT_ID }, 'parentId is only for decision subtask'],
    [
      'a subtask with duplicateOfId',
      { decision: 'subtask', parentId: PARENT_ID, duplicateOfId: SUBTASK_ID },
      'duplicateOfId is only for decision duplicate',
    ],
  ] as const)('rejects %s', (_case, changes, error) => {
    expect(errorsOf(draftWith(changes), { ...CONTEXT, related: PARENT })).toEqual([error])
  })

  it('rejects an empty title, a long reason and six assumptions with their paths', () => {
    const errors = errorsOf(
      draftWith({
        title: '   ',
        reason: 'x'.repeat(DRAFT_REASON_MAX_LENGTH + 1),
        assumptions: ['1', '2', '3', '4', '5', '6'],
      }),
      CONTEXT,
    )

    expect(errors).toEqual([
      expect.stringMatching(/^title: /),
      expect.stringMatching(/^reason: /),
      expect.stringMatching(/^assumptions: /),
    ])
  })

  it('rejects a submit before any search', () => {
    expect(errorsOf(draftWith(), { ...CONTEXT, hasSearched: false })).toEqual([
      'Call search_tasks with key words from the text before you submit',
    ])
  })

  it.each([
    ['a missing parent', null, `Task ${PARENT_ID} does not exist`],
    [
      'a parent that is a subtask',
      { ...PARENT, parentId: 1 },
      `Task ${PARENT_ID} is a subtask and cannot get subtasks: use its parent 1 or decision new`,
    ],
    [
      'a done parent',
      { ...PARENT, status: 'done' },
      `Task ${PARENT_ID} is done and cannot get new subtasks`,
    ],
  ] as const)('rejects a subtask of %s', (_case, related, error) => {
    const input = draftWith({ decision: 'subtask', parentId: PARENT_ID })

    expect(errorsOf(input, { ...CONTEXT, related })).toEqual([error])
  })

  it('points to the existing subtask with the same title', () => {
    const input = draftWith({
      decision: 'subtask',
      parentId: PARENT_ID,
      title: 'add a  WELCOME email',
    })

    expect(errorsOf(input, { ...CONTEXT, related: PARENT })).toEqual([
      `Task ${PARENT_ID} already has subtask ${SUBTASK_ID} with this title: use decision duplicate with duplicateOfId ${SUBTASK_ID}`,
    ])
  })

  it('rejects a duplicate of a missing task', () => {
    const input = draftWith({ decision: 'duplicate', duplicateOfId: MISSING_TASK_ID })

    expect(errorsOf(input, CONTEXT)).toEqual([`Task ${MISSING_TASK_ID} does not exist`])
  })

  it.each([
    ['a subtask', { decision: 'subtask', parentId: PARENT_ID }],
    ['a duplicate', { decision: 'duplicate', duplicateOfId: PARENT_ID }],
  ] as const)('rejects %s of an existing task it has not looked up', (_case, changes) => {
    const context: DraftTaskContext = { ...CONTEXT, related: PARENT, seenTasks: new Map() }

    expect(errorsOf(draftWith(changes), context)).toEqual([
      `Task ${PARENT_ID} was not returned by search_tasks or get_task in this run: look it up with search_tasks or get_task first`,
    ])
  })

  it('rejects a new task with the title of a task it has seen', () => {
    const seenTasks = new Map<number, SeenTask>([
      [7, { title: 'add a DARK theme', status: 'done', parentId: null }],
    ])

    expect(errorsOf(draftWith(), { ...CONTEXT, seenTasks })).toEqual([
      'Task 7 has the same title: use decision duplicate or change the title',
    ])
  })

  it('needs an assumption when the user asked for no questions', () => {
    const context: DraftTaskContext = { ...CONTEXT, mode: 'skip-questions' }

    expect(errorsOf(draftWith(), context)).toEqual([
      'The user asked for no questions: list at least one assumption you made',
    ])
    expect(validateDraftTask(draftWith({ assumptions: ['Web only'] }), context).accepted).toBe(true)
  })
})
