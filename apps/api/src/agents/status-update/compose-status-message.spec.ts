import { describe, expect, it } from 'vitest'

import type { StatusUpdateBasis } from '@devlog/shared'

import { composeStatusMessage } from './compose-status-message.js'

const BASIS: StatusUpdateBasis = {
  task: { id: 1, title: 'Обновить отчёты', status: 'in-progress' },
  parent: null,
  done: [{ id: 2, title: 'Собрать данные' }],
  next: [{ id: 3, title: 'Построить графики', status: 'todo' }],
  blockers: [
    { text: 'Ждём доступ', task: { id: 9, title: 'Выдать доступ', status: 'todo' } },
    { text: 'Нет макета', task: null },
  ],
  subtasks: { done: 1, total: 2 },
  lastActivityDays: 6,
  isStale: true,
}

describe('composeStatusMessage', () => {
  it('builds the title line, the summary lines and one line per item in Russian', () => {
    const message = composeStatusMessage(
      { tone: 'blocked', summary: '  Работа стоит.\n\n  Графики позже.  ', basis: BASIS },
      'Russian',
    )

    expect(message.split('\n')).toEqual([
      '*Обновить отчёты* — Заблокировано',
      'Работа стоит.',
      'Графики позже.',
      '• Готово: Собрать данные',
      '• Дальше: Построить графики',
      '• Блокер: Ждём доступ (#9 Выдать доступ)',
      '• Блокер: Нет макета',
    ])
  })

  it('leaves out the item lines when there are no items', () => {
    const basis: StatusUpdateBasis = { ...BASIS, done: [], next: [], blockers: [] }

    expect(composeStatusMessage({ tone: 'at-risk', summary: 'Stalled.', basis }, 'English')).toBe(
      '*Обновить отчёты* — At risk\nStalled.',
    )
  })
})
