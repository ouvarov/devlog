import { type Tool, tool } from 'ai'
import { z } from 'zod'

import type { TaskView } from '@devlog/shared'

import type { TasksReader } from '../../tasks/tasks.reader.js'
import { SEARCH_WORD_MIN_LENGTH, searchWordsOf } from './search-words.js'

const SEARCH_TASKS_TOOL = 'search_tasks'
const SEARCH_RESULT_LIMIT = 10

type SearchRow = Pick<TaskView, 'id' | 'title' | 'status' | 'priority' | 'parentId'>

type SearchTasksOutput = { tasks: SearchRow[] }

type ToolError = { error: string }

type FoundTasksListener = (rows: readonly SearchRow[]) => void

const SearchTasksInputSchema = z.object({
  query: z.string().describe('Words to look for in task titles and descriptions'),
})

type SearchTasksInput = z.infer<typeof SearchTasksInputSchema>

const toSearchRow = (task: TaskView): SearchRow => ({
  id: task.id,
  title: task.title,
  status: task.status,
  priority: task.priority,
  parentId: task.parentId,
})

const createSearchTasksTool = (
  tasksReader: TasksReader,
  onFound?: FoundTasksListener,
): Tool<SearchTasksInput, SearchTasksOutput | ToolError> =>
  tool({
    description:
      'Find existing tasks whose title or description contains any of the words, to avoid duplicating them.',
    inputSchema: SearchTasksInputSchema,
    execute: async ({ query }): Promise<SearchTasksOutput | ToolError> => {
      const words = searchWordsOf(query)
      if (words.length === 0) {
        return { error: `Use words of at least ${SEARCH_WORD_MIN_LENGTH} characters` }
      }
      const found = await tasksReader.searchByWords(words, SEARCH_RESULT_LIMIT)
      const rows = found.map(toSearchRow)
      onFound?.(rows)
      return { tasks: rows }
    },
  })

export { createSearchTasksTool, SEARCH_RESULT_LIMIT, SEARCH_TASKS_TOOL }
export type { FoundTasksListener, SearchRow, SearchTasksOutput, ToolError }
