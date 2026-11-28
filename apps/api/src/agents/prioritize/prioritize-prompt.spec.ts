import { describe, expect, it } from 'vitest'

import type { TaskView } from '@devlog/shared'

import { buildPrioritizePrompt } from './prioritize-prompt.js'

const NOW = new Date('2026-11-27T12:00:00.000Z')
const CREATED_AT = '2026-11-20T10:00:00.000Z'

const taskWith = (id: number, title: string): TaskView => ({
  id,
  title,
  description: '',
  status: 'todo',
  priority: 'medium',
  parentId: null,
  subtaskCount: 0,
  subtaskDoneCount: 0,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  completedAt: null,
})

describe('buildPrioritizePrompt', () => {
  it('states the date and the number of open tasks', () => {
    const prompt = buildPrioritizePrompt([taskWith(1, 'Fix login'), taskWith(2, 'Add docs')], NOW)

    expect(prompt).toContain('Today is 2026-11-27.')
    expect(prompt).toContain('There are 2 open tasks.')
  })

  it('asks for English when most titles are English', () => {
    const prompt = buildPrioritizePrompt(
      [
        taskWith(12, 'Розібратися з повільними запитами в дашборді'),
        taskWith(1, 'Set up CI pipeline for the monorepo'),
        taskWith(2, 'Fix flaky login e2e test'),
      ],
      NOW,
    )

    expect(prompt).toContain('Write the reasons and the summary in English.')
  })

  it('asks for Ukrainian when most titles are Ukrainian', () => {
    const prompt = buildPrioritizePrompt(
      [
        taskWith(1, 'Оновити README з інструкцією запуску'),
        taskWith(2, 'Розібратися з повільними запитами'),
      ],
      NOW,
    )

    expect(prompt).toContain('Write the reasons and the summary in Ukrainian.')
  })
})
