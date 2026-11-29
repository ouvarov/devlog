import { describe, expect, it } from 'vitest'

import { COPY_STATUS_TEXT, formatLastChange, formatSubtaskCount, toCopyState } from './statusUpdate'

describe('toCopyState', () => {
  it('turns the copy result into the line the live region reads', () => {
    expect(COPY_STATUS_TEXT[toCopyState(true)]).toBe('Copied to the clipboard.')
    expect(COPY_STATUS_TEXT[toCopyState(false)]).toBe(
      'Could not copy. The text is selected: press Ctrl+C (Cmd+C on Mac).',
    )
  })

  it('says nothing before the first copy', () => {
    expect(COPY_STATUS_TEXT.idle).toBe('')
  })
})

describe('formatLastChange', () => {
  it('says today, one day or several days ago', () => {
    expect(formatLastChange(0)).toBe('Today')
    expect(formatLastChange(1)).toBe('1 day ago')
    expect(formatLastChange(11)).toBe('11 days ago')
  })
})

describe('formatSubtaskCount', () => {
  it('shows done of total, or none when the task has no subtasks', () => {
    expect(formatSubtaskCount({ done: 1, total: 2 })).toBe('1/2 done')
    expect(formatSubtaskCount({ done: 0, total: 0 })).toBe('None')
  })
})
