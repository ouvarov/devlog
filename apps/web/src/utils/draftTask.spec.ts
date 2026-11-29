import { describe, expect, it } from 'vitest'

import type { DraftTaskResponse } from '@devlog/shared'

import {
  DUPLICATE_RESPONSE,
  NEW_RESPONSE,
  SUBTASK_RESPONSE,
  UKRAINIAN_RESPONSE,
} from '@/fixtures/draftTaskResponse'

import {
  duplicateOfProposal,
  formParentOf,
  toClarifiedRequest,
  toSkipRequest,
  toStartRequest,
  toTaskFormValues,
} from './draftTask'

const QUESTIONS = ['What is the thing?', 'Where is it?']

const proposalOf = (response: DraftTaskResponse) => {
  if (response.kind !== 'proposal') throw new Error('Expected a proposal')
  return response.proposal
}

describe('toStartRequest', () => {
  it('sends the trimmed text when questions are allowed', () => {
    expect(toStartRequest('  Export tasks to CSV  ', false)).toStrictEqual({
      success: true,
      data: { text: 'Export tasks to CSV' },
    })
  })

  it('sends skipClarification when the user wants no questions', () => {
    expect(toStartRequest('Export tasks', true)).toStrictEqual({
      success: true,
      data: { text: 'Export tasks', skipClarification: true },
    })
  })

  it('asks for a text when it is empty', () => {
    expect(toStartRequest('   ', false)).toEqual({
      success: false,
      errors: 'This field is required',
    })
  })

  it('names the limit when the text is too long', () => {
    expect(toStartRequest('x'.repeat(2001), false)).toEqual({
      success: false,
      errors: 'Must be at most 2000 characters',
    })
  })
})

describe('toSkipRequest', () => {
  it('resends the same text without questions', () => {
    expect(toSkipRequest('fix the thing')).toStrictEqual({
      text: 'fix the thing',
      skipClarification: true,
    })
  })
})

describe('toClarifiedRequest', () => {
  it('sends the text, the questions as received and the trimmed answers', () => {
    expect(toClarifiedRequest('fix the thing', QUESTIONS, ['  The login  ', 'CI'])).toStrictEqual({
      success: true,
      data: {
        text: 'fix the thing',
        clarification: { questions: QUESTIONS, answers: ['The login', 'CI'] },
      },
    })
  })

  it('marks each empty answer by its position', () => {
    expect(toClarifiedRequest('fix the thing', QUESTIONS, ['The login', ' '])).toEqual({
      success: false,
      errors: {
        answers: { 1: 'This field is required' },
        message: 'Answer the marked questions to continue.',
      },
    })
  })
})

describe('toTaskFormValues', () => {
  it('fills the form with the proposed fields', () => {
    expect(toTaskFormValues(proposalOf(UKRAINIAN_RESPONSE))).toStrictEqual({
      title: 'Додати експорт задач у CSV для звітів менеджера',
      description:
        'Треба додати експорт задач у CSV, щоб менеджер міг робити звіти раз на тиждень.',
      status: 'todo',
      priority: 'medium',
    })
  })

  it('leaves the description empty when the proposal has none', () => {
    const proposal = { ...proposalOf(NEW_RESPONSE), description: undefined }

    expect(toTaskFormValues(proposal).description).toBe('')
  })
})

describe('formParentOf', () => {
  it('gives the parent only for a subtask', () => {
    expect(formParentOf(proposalOf(SUBTASK_RESPONSE))).toEqual({
      id: 7,
      title: 'Migrate user avatars to object storage',
    })
    expect(formParentOf(proposalOf(NEW_RESPONSE))).toBeNull()
    expect(formParentOf(proposalOf(DUPLICATE_RESPONSE))).toBeNull()
  })
})

describe('duplicateOfProposal', () => {
  it('gives the existing task only for a duplicate', () => {
    expect(duplicateOfProposal(proposalOf(DUPLICATE_RESPONSE))).toMatchObject({ id: 2 })
    expect(duplicateOfProposal(proposalOf(NEW_RESPONSE))).toBeNull()
    expect(duplicateOfProposal(proposalOf(SUBTASK_RESPONSE))).toBeNull()
  })
})
