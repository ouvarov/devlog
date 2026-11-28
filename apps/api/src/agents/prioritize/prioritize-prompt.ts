import type { TaskView } from '@devlog/shared'

import { detectTextLanguage } from '../runtime/detect-text-language.js'

const buildPrioritizePrompt = (openTasks: readonly TaskView[], now: Date): string => {
  const language = detectTextLanguage(openTasks.map((task) => task.title))
  return [
    `Today is ${now.toISOString().slice(0, 10)}.`,
    `There are ${openTasks.length} open tasks.`,
    'Decide what to focus on now and submit the plan with submit_plan.',
    `Write the reasons and the summary in ${language}.`,
  ].join('\n')
}

export { buildPrioritizePrompt }
