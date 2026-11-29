import { describe, expect, it } from 'vitest'

import type { DraftTaskResponse } from '@devlog/shared'

import { DUPLICATE_RESPONSE, NEW_RESPONSE, SUBTASK_RESPONSE } from '@/fixtures/draftTaskResponse'
import type { AddTaskDraft } from '@/types/draftTask'

import { applyProposal, makeTopLevel, toNewTaskInput } from './addTask'

const FIXED_PARENT_ID = 3
const PARENT = { id: 7, title: 'Migrate user avatars to object storage' }

const proposalOf = (response: DraftTaskResponse) => {
  if (response.kind !== 'proposal') throw new Error('Expected a proposal')
  return response.proposal
}

const draftWithParent = (): AddTaskDraft => ({
  ...applyProposal(proposalOf(NEW_RESPONSE)),
  parent: PARENT,
})

const parentIdOf = (fixedParentId: number | undefined, draft: AddTaskDraft) => {
  const input = toNewTaskInput(draft.values, fixedParentId, draft)
  if (!input.success) throw new Error('Expected a valid task')
  return input.data.parentId
}

describe('applyProposal', () => {
  it('fills the form and sets the parent for a subtask', () => {
    expect(applyProposal(proposalOf(SUBTASK_RESPONSE))).toEqual({
      values: {
        title: 'Delete old avatar files from app server disk after bucket verification',
        description:
          'Delete the old avatar files from the app server disk once the bucket copy is verified.',
        status: 'todo',
        priority: 'medium',
      },
      parent: PARENT,
      duplicateOf: null,
    })
  })

  it('clears the parent for a new task', () => {
    expect(applyProposal(proposalOf(NEW_RESPONSE))).toMatchObject({
      values: { title: 'Fix password reset email delivery for Outlook addresses' },
      parent: null,
      duplicateOf: null,
    })
  })

  it('clears the parent and keeps the possible duplicate as a note', () => {
    expect(applyProposal(proposalOf(DUPLICATE_RESPONSE))).toMatchObject({
      parent: null,
      duplicateOf: { id: 2, title: 'Fix flaky login e2e test' },
    })
  })
})

describe('makeTopLevel', () => {
  it('drops the parent and keeps the form values', () => {
    const draft = draftWithParent()

    expect(makeTopLevel(draft)).toEqual({ ...draft, parent: null })
  })
})

describe('toNewTaskInput', () => {
  it('sends the parent of an applied subtask', () => {
    expect(parentIdOf(undefined, draftWithParent())).toBe(PARENT.id)
  })

  it('sends the fixed parent of Add subtask over any other', () => {
    expect(parentIdOf(FIXED_PARENT_ID, draftWithParent())).toBe(FIXED_PARENT_ID)
    expect(parentIdOf(FIXED_PARENT_ID, makeTopLevel(draftWithParent()))).toBe(FIXED_PARENT_ID)
  })

  it('sends no parent for a top-level task', () => {
    expect(parentIdOf(undefined, makeTopLevel(draftWithParent()))).toBeUndefined()
    expect(parentIdOf(undefined, applyProposal(proposalOf(DUPLICATE_RESPONSE)))).toBeUndefined()
  })
})
