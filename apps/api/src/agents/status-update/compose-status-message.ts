import type { StatusBlocker, StatusUpdateBasis, StatusUpdateTone } from '@devlog/shared'

import type { TextLanguage } from '../runtime/detect-text-language.js'

type MessageLabels = {
  tones: Record<StatusUpdateTone, string>
  done: string
  next: string
  blocked: string
}

type StatusMessageParts = {
  tone: StatusUpdateTone
  summary: string
  basis: StatusUpdateBasis
}

const MESSAGE_LABELS: Record<TextLanguage, MessageLabels> = {
  English: {
    tones: { done: 'Done', 'on-track': 'On track', 'at-risk': 'At risk', blocked: 'Blocked' },
    done: 'Done',
    next: 'Next',
    blocked: 'Blocked',
  },
  Ukrainian: {
    tones: {
      done: 'Готово',
      'on-track': 'За планом',
      'at-risk': 'Під загрозою',
      blocked: 'Заблоковано',
    },
    done: 'Готово',
    next: 'Далі',
    blocked: 'Блокер',
  },
  Russian: {
    tones: {
      done: 'Готово',
      'on-track': 'По плану',
      'at-risk': 'Под угрозой',
      blocked: 'Заблокировано',
    },
    done: 'Готово',
    next: 'Дальше',
    blocked: 'Блокер',
  },
}

const summaryLinesOf = (summary: string): string[] =>
  summary
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

const blockerLineOf = (label: string, { text, task }: StatusBlocker): string =>
  task ? `• ${label}: ${text} (#${task.id} ${task.title})` : `• ${label}: ${text}`

const composeStatusMessage = (
  { tone, summary, basis }: StatusMessageParts,
  language: TextLanguage,
): string => {
  const labels = MESSAGE_LABELS[language]
  return [
    `*${basis.task.title}* — ${labels.tones[tone]}`,
    ...summaryLinesOf(summary),
    ...basis.done.map(({ title }) => `• ${labels.done}: ${title}`),
    ...basis.next.map(({ title }) => `• ${labels.next}: ${title}`),
    ...basis.blockers.map((blocker) => blockerLineOf(labels.blocked, blocker)),
  ].join('\n')
}

export { composeStatusMessage, summaryLinesOf }
export type { StatusMessageParts }
