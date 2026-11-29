import { describe, expect, it } from 'vitest'

import { STALE_AFTER_DAYS, type TaskDetail, type TaskStatus, type TaskView } from '@devlog/shared'

import { activityOf } from './task-activity.js'

const NOW = new Date('2026-11-29T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000

const daysAgo = (days: number): string => new Date(NOW.getTime() - days * DAY_MS).toISOString()

const taskViewWith = (id: number, status: TaskStatus, updatedDaysAgo: number): TaskView => ({
  id,
  title: `Task ${id}`,
  description: '',
  status,
  priority: 'medium',
  parentId: null,
  subtaskCount: 0,
  subtaskDoneCount: 0,
  createdAt: daysAgo(30),
  updatedAt: daysAgo(updatedDaysAgo),
  completedAt: null,
})

const taskWith = (
  status: TaskStatus,
  updatedDaysAgo: number,
  subtaskUpdatedDaysAgo: number[] = [],
): TaskDetail => ({
  ...taskViewWith(1, status, updatedDaysAgo),
  subtasks: subtaskUpdatedDaysAgo.map((days, index) => taskViewWith(index + 2, 'todo', days)),
  parent: null,
})

describe('activityOf', () => {
  it('takes the newest change among the task and its subtasks', () => {
    expect(activityOf(taskWith('in-progress', 10, [8, 2, 6]), NOW)).toEqual({
      lastActivityDays: 2,
      isStale: false,
    })
  })

  it('counts a task with no change for STALE_AFTER_DAYS days as stale', () => {
    expect(activityOf(taskWith('in-progress', STALE_AFTER_DAYS), NOW)).toEqual({
      lastActivityDays: STALE_AFTER_DAYS,
      isStale: true,
    })
  })

  it('does not count a task changed a day before the limit as stale', () => {
    expect(activityOf(taskWith('todo', STALE_AFTER_DAYS - 1), NOW).isStale).toBe(false)
  })

  it('never counts a done task as stale', () => {
    expect(activityOf(taskWith('done', 30, [30]), NOW)).toEqual({
      lastActivityDays: 30,
      isStale: false,
    })
  })
})
