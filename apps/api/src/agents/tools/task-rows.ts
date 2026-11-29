import type { TaskDetail, TaskView } from '@devlog/shared'

import { daysSince } from './task-age.js'

type CompactTaskRow = {
  id: number
  title: string
  status: TaskView['status']
  priority: TaskView['priority']
  parentId: number | null
  ageDays: number
  staleDays: number
  openSubtasks: number
}

type TaskDetailOutput = CompactTaskRow & {
  description: string
  parent: TaskDetail['parent']
  subtasks: CompactTaskRow[]
}

const toCompactRow = (task: TaskView, now: Date): CompactTaskRow => ({
  id: task.id,
  title: task.title,
  status: task.status,
  priority: task.priority,
  parentId: task.parentId,
  ageDays: daysSince(task.createdAt, now),
  staleDays: daysSince(task.updatedAt, now),
  openSubtasks: task.subtaskCount - task.subtaskDoneCount,
})

const toTaskDetailOutput = (task: TaskDetail, now: Date): TaskDetailOutput => ({
  ...toCompactRow(task, now),
  description: task.description,
  parent: task.parent,
  subtasks: task.subtasks.map((subtask) => toCompactRow(subtask, now)),
})

export { toCompactRow, toTaskDetailOutput }
export type { CompactTaskRow, TaskDetailOutput }
