import type { MockPrompt } from './scripted-model.js'

const parseJsonLine = (line: string): unknown => {
  if (!line.startsWith('{')) return undefined
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

const promptLinesOf = (prompt: MockPrompt): string[] =>
  prompt.flatMap((message) => {
    if (message.role !== 'user') return []
    return message.content.flatMap((part) => (part.type === 'text' ? part.text.split('\n') : []))
  })

const normalizeTitle = (title: string): string => title.trim().replace(/\s+/g, ' ').toLowerCase()

export { normalizeTitle, parseJsonLine, promptLinesOf }
