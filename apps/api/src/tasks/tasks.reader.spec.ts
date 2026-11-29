import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import type { Database } from '../db/database.js'
import { MIGRATIONS_DIR } from '../db/db.paths.js'
import * as schema from '../db/schema/index.js'
import { tasks } from '../db/schema/index.js'
import { TasksReader } from './tasks.reader.js'
import { TasksRepository } from './tasks.repository.js'

const ABOVE_LIST_LIMIT = 501

describe('TasksReader', () => {
  let pglite: PGlite
  let db: Database
  let tasksReader: TasksReader

  beforeAll(async () => {
    pglite = await PGlite.create('memory://')
    db = drizzle({ client: pglite, schema })
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR })
    tasksReader = new TasksReader(new TasksRepository(db))
  })

  afterAll(async () => {
    await pglite.close()
  })

  beforeEach(async () => {
    await db.execute(sql`truncate table ${tasks} restart identity`)
  })

  describe('summarizeOpen', () => {
    it('answers zero counts on an empty board', async () => {
      expect(await tasksReader.summarizeOpen()).toEqual({
        openTasks: 0,
        inProgress: 0,
        openByPriority: { high: 0, medium: 0, low: 0 },
      })
    })

    it('counts every open task and subtask without a row limit, and skips done tasks', async () => {
      const [parent] = await db
        .insert(tasks)
        .values({ title: 'Improve onboarding', status: 'in-progress', priority: 'high' })
        .returning({ id: tasks.id })
      await db.insert(tasks).values([
        { title: 'Add a welcome email', priority: 'medium', parentId: parent?.id },
        { title: 'Ship the release', status: 'done', priority: 'high', completedAt: new Date() },
        ...Array.from({ length: ABOVE_LIST_LIMIT }, (_, index) => ({
          title: `Backlog item ${index}`,
          priority: 'low' as const,
        })),
      ])

      expect(await tasksReader.summarizeOpen()).toEqual({
        openTasks: ABOVE_LIST_LIMIT + 2,
        inProgress: 1,
        openByPriority: { high: 1, medium: 1, low: ABOVE_LIST_LIMIT },
      })
    })
  })
})
