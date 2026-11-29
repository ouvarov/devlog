import { z } from 'zod'

import { normalizeTitle, parseJsonLine, promptLinesOf } from './mock-prompt.js'
import {
  type MockCallOptions,
  type MockGenerateResult,
  type MockScript,
  offeredToolNamesOf,
  toolCallStep,
  toolOutputsIn,
} from './scripted-model.js'

const MOCK_TITLE_MAX_LENGTH = 80
const MOCK_CLEAR_TEXT_MIN_WORDS = 3
const MOCK_SEARCH_WORD_MIN_LENGTH = 3
const FALLBACK_SEARCH_QUERY = 'task'
const MOCK_ASSUMPTION = 'Mock: no real model was called.'

const PromptTextSchema = z.object({ text: z.string() })

const SearchedTasksSchema = z.object({
  tasks: z.array(z.object({ id: z.int(), title: z.string() })),
})

const userTextIn = (options: MockCallOptions): string => {
  for (const line of promptLinesOf(options.prompt)) {
    const prompt = PromptTextSchema.safeParse(parseJsonLine(line))
    if (prompt.success) return prompt.data.text
  }
  return ''
}

const titleOf = (text: string): string =>
  (text.trim().split('\n')[0] ?? '').trim().slice(0, MOCK_TITLE_MAX_LENGTH)

const sameTitleTaskIdIn = (options: MockCallOptions, title: string): number | undefined => {
  const searched = SearchedTasksSchema.safeParse(
    toolOutputsIn(options.prompt, 'search_tasks').at(-1),
  )
  if (!searched.success) return undefined
  return searched.data.tasks.find((task) => normalizeTitle(task.title) === normalizeTitle(title))
    ?.id
}

const searchTextWords = (options: MockCallOptions): MockGenerateResult => {
  const words = userTextIn(options)
    .split(/\s+/)
    .filter((word) => word.length >= MOCK_SEARCH_WORD_MIN_LENGTH)
  return toolCallStep('search_tasks', {
    query: words.length > 0 ? words.join(' ') : FALLBACK_SEARCH_QUERY,
  })
}

const askAboutText = (text: string): MockGenerateResult =>
  toolCallStep('ask_clarification', {
    questions: [
      `What should be true when "${titleOf(text)}" is done?`,
      'Which part of the product does it touch?',
    ],
  })

const submitDraftOfText = (options: MockCallOptions): MockGenerateResult => {
  const text = userTextIn(options)
  const title = titleOf(text)
  const duplicateOfId = sameTitleTaskIdIn(options, title)
  const draft = {
    title,
    description: text.trim(),
    priority: 'medium',
    status: 'todo',
    priorityReason: 'Mock reason: medium is the default priority.',
    assumptions: [MOCK_ASSUMPTION],
  }
  if (duplicateOfId !== undefined) {
    return toolCallStep('submit_draft', {
      ...draft,
      decision: 'duplicate',
      duplicateOfId,
      reason: `Mock reason: task ${duplicateOfId} has the same title.`,
    })
  }
  return toolCallStep('submit_draft', {
    ...draft,
    decision: 'new',
    reason: 'Mock reason: no task with the same title was found.',
  })
}

const answerText = (options: MockCallOptions): MockGenerateResult => {
  const text = userTextIn(options)
  const isVague = text.trim().split(/\s+/).length < MOCK_CLEAR_TEXT_MIN_WORDS
  if (isVague && offeredToolNamesOf(options).has('ask_clarification')) return askAboutText(text)
  return submitDraftOfText(options)
}

const DRAFT_TASK_MOCK_SCRIPT: MockScript = [searchTextWords, answerText]

export { DRAFT_TASK_MOCK_SCRIPT, submitDraftOfText }
