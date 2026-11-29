import { describe, expect, it } from 'vitest'

import {
  DECOMPOSE_CLARIFY_MOCK_SCRIPT,
  DECOMPOSE_PROPOSAL_MOCK_SCRIPT,
} from './decompose-mock-script.js'
import { pickDemoMockScript } from './demo-mock-scripts.js'
import { DRAFT_TASK_MOCK_SCRIPT } from './draft-task-mock-script.js'
import { PRIORITIZE_MOCK_SCRIPT } from './prioritize-mock-script.js'
import type { MockCallOptions } from './scripted-model.js'
import { STATUS_UPDATE_MOCK_SCRIPT } from './status-update-mock-script.js'

const offering = (toolNames: string[]): MockCallOptions => ({
  prompt: [],
  tools: toolNames.map((name) => ({ type: 'function', name, inputSchema: {} })),
})

describe('pickDemoMockScript', () => {
  it.each([
    [
      'status-update when submit_status_update is offered with get_task and search_tasks',
      ['get_task', 'search_tasks', 'submit_status_update'],
      STATUS_UPDATE_MOCK_SCRIPT,
    ],
    [
      'status-update when only submit_status_update is left',
      ['submit_status_update'],
      STATUS_UPDATE_MOCK_SCRIPT,
    ],
    [
      'draft-task when submit_draft is offered with ask_clarification',
      ['search_tasks', 'get_task', 'ask_clarification', 'submit_draft'],
      DRAFT_TASK_MOCK_SCRIPT,
    ],
    ['draft-task when only submit_draft is left', ['submit_draft'], DRAFT_TASK_MOCK_SCRIPT],
    [
      'decompose questions when ask_clarification comes with submit_subtasks',
      ['search_tasks', 'ask_clarification', 'submit_subtasks'],
      DECOMPOSE_CLARIFY_MOCK_SCRIPT,
    ],
    [
      'the decompose proposal without ask_clarification',
      ['search_tasks', 'submit_subtasks'],
      DECOMPOSE_PROPOSAL_MOCK_SCRIPT,
    ],
    ['prioritize otherwise', ['list_tasks', 'get_task', 'submit_plan'], PRIORITIZE_MOCK_SCRIPT],
  ])('picks %s', (_case, toolNames, script) => {
    expect(pickDemoMockScript(offering(toolNames))).toBe(script)
  })
})
