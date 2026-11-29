import { STALE_AFTER_DAYS, type TaskDetail } from '@devlog/shared'

import { daysSince } from '../tools/task-age.js'

type TaskActivity = { lastActivityDays: number; isStale: boolean }

// A parent row is not touched when one of its subtasks changes, so the newest change of the
// subtasks counts as activity of the parent.
const activityOf = (task: TaskDetail, now: Date): TaskActivity => {
  const lastActivityDays = Math.min(
    ...[task, ...task.subtasks].map(({ updatedAt }) => daysSince(updatedAt, now)),
  )
  return {
    lastActivityDays,
    isStale: task.status !== 'done' && lastActivityDays >= STALE_AFTER_DAYS,
  }
}

export { activityOf }
export type { TaskActivity }
