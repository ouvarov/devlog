import { z } from 'zod'

import { hasNoIssues } from './schema-helpers.js'

const CLARIFY_MIN_QUESTIONS = 1
const CLARIFY_MAX_QUESTIONS = 3
const CLARIFY_QUESTION_MAX_LENGTH = 300
const CLARIFY_ANSWER_MAX_LENGTH = 500

const ClarifyQuestionSchema = z.string().trim().min(1).max(CLARIFY_QUESTION_MAX_LENGTH)
const ClarifyAnswerSchema = z.string().trim().min(1).max(CLARIFY_ANSWER_MAX_LENGTH)
const ClarifyQuestionsSchema = z
  .array(ClarifyQuestionSchema)
  .min(CLARIFY_MIN_QUESTIONS)
  .max(CLARIFY_MAX_QUESTIONS)

const ClarificationSchema = z
  .object({
    questions: ClarifyQuestionsSchema,
    answers: z.array(ClarifyAnswerSchema).min(CLARIFY_MIN_QUESTIONS).max(CLARIFY_MAX_QUESTIONS),
  })
  .strict()
  .refine(({ questions, answers }) => questions.length === answers.length, {
    message: 'Each question needs exactly one answer',
    path: ['answers'],
    when: hasNoIssues,
  })

const ClarifySchema = z.object({ questions: ClarifyQuestionsSchema }).strict()

type Clarification = z.infer<typeof ClarificationSchema>
type Clarify = z.infer<typeof ClarifySchema>

export {
  CLARIFY_ANSWER_MAX_LENGTH,
  CLARIFY_MAX_QUESTIONS,
  CLARIFY_MIN_QUESTIONS,
  CLARIFY_QUESTION_MAX_LENGTH,
  ClarificationSchema,
  ClarifyQuestionsSchema,
  ClarifySchema,
}
export type { Clarification, Clarify }
