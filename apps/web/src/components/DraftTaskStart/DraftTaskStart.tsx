'use client'

import { type FC, type FormEvent, useId } from 'react'

import { CLARIFY_MAX_QUESTIONS, DRAFT_TEXT_MAX_LENGTH } from '@devlog/shared'

import { Button } from '@/components/Button/Button'

import styles from './DraftTaskStart.module.scss'

type DraftTaskStartProps = {
  textError: string | null
  isNotConfigured: boolean
  onStart: (text: string, isSkippingQuestions: boolean) => void
  onBack: () => void
}

const TEXT_FIELD = 'text'
const SKIP_FIELD = 'skipQuestions'

const DraftTaskStart: FC<DraftTaskStartProps> = ({
  textError,
  isNotConfigured,
  onStart,
  onBack,
}) => {
  const textId = useId()
  const errorId = useId()
  const optionId = useId()
  const hintId = useId()

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const text = formData.get(TEXT_FIELD)
    onStart(typeof text === 'string' ? text : '', formData.has(SKIP_FIELD))
  }

  return (
    <form className={styles.start} noValidate onSubmit={handleSubmit}>
      <p className={styles.note}>
        Write what needs to be done in your own words. The assistant searches the board and suggests
        a new task, a subtask of an open task, or points to a task that already exists. If the text
        is too vague, it first asks up to {CLARIFY_MAX_QUESTIONS} questions. Nothing is saved until
        you press Create.
      </p>
      <div className={styles.field}>
        <label htmlFor={textId}>What needs to be done?</label>
        <textarea
          id={textId}
          name={TEXT_FIELD}
          className={styles.control}
          rows={5}
          required
          maxLength={DRAFT_TEXT_MAX_LENGTH}
          autoFocus
          aria-invalid={textError ? true : undefined}
          aria-describedby={textError ? errorId : undefined}
        />
        {textError && (
          <p id={errorId} className={styles.error}>
            {textError}
          </p>
        )}
      </div>
      <div className={styles.option}>
        <input id={optionId} name={SKIP_FIELD} type="checkbox" />
        <label htmlFor={optionId}>Don&apos;t ask questions, state assumptions instead</label>
      </div>
      {isNotConfigured && (
        <p id={hintId} className={styles.hint}>
          Set an LLM key or LLM_PROVIDER=mock to run agents.
        </p>
      )}
      <div className={styles.actions}>
        <Button onClick={onBack}>Back to the form</Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isNotConfigured}
          aria-describedby={isNotConfigured ? hintId : undefined}
        >
          Suggest
        </Button>
      </div>
    </form>
  )
}

export { DraftTaskStart }
