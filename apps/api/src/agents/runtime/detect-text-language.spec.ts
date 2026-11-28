import { describe, expect, it } from 'vitest'

import { detectTextLanguage } from './detect-text-language.js'

describe('detectTextLanguage', () => {
  it('detects English', () => {
    expect(detectTextLanguage(['Fix flaky login e2e test', 'Improve performance'])).toBe('English')
  })

  it('detects Ukrainian', () => {
    expect(detectTextLanguage(['Покращити онбординг', 'Оновити README з інструкцією'])).toBe(
      'Ukrainian',
    )
  })

  it('detects Russian', () => {
    expect(detectTextLanguage(['Улучшить онбординг', 'Разобраться с медленными запросами'])).toBe(
      'Russian',
    )
  })

  it('treats Cyrillic without Ukrainian or Russian letters as Ukrainian', () => {
    expect(detectTextLanguage(['Зробити онбординг краще'])).toBe('Ukrainian')
  })

  it('prefers Ukrainian when both Ukrainian and Russian letters appear', () => {
    expect(detectTextLanguage(['Підготувати звіт', 'съесть'])).toBe('Ukrainian')
  })

  it('keeps English for mostly English titles with a few Ukrainian ones', () => {
    const titles = [
      'Set up CI pipeline for the monorepo',
      'Fix flaky login e2e test',
      'Improve performance',
      'Make onboarding better',
      'Add rate limiting to the public API',
      'Оновити README з інструкцією запуску',
      'Розібратися з повільними запитами в дашборді',
    ]

    expect(detectTextLanguage(titles)).toBe('English')
  })

  it('falls back to English on a tie', () => {
    expect(detectTextLanguage(['abcd', 'абвг'])).toBe('English')
  })

  it('falls back to English when there are no letters', () => {
    expect(detectTextLanguage([])).toBe('English')
    expect(detectTextLanguage(['', '123 - 456 !'])).toBe('English')
  })
})
