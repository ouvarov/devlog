import { type FC, useId } from 'react'

import { Button } from '@/components/Button/Button'

import styles from './StatusUpdateStart.module.scss'

type StatusUpdateStartProps = {
  isNotConfigured: boolean
  onStart: () => void
  onCancel: () => void
}

const StatusUpdateStart: FC<StatusUpdateStartProps> = ({ isNotConfigured, onStart, onCancel }) => {
  const hintId = useId()

  return (
    <div className={styles.start}>
      <p className={styles.note}>
        The agent reads the task and its subtasks and writes a short update for Slack. Nothing in
        the task changes.
      </p>
      {isNotConfigured && (
        <p id={hintId} className={styles.hint}>
          Set an LLM key or LLM_PROVIDER=mock to run agents.
        </p>
      )}
      <div className={styles.actions}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="primary"
          disabled={isNotConfigured}
          aria-describedby={isNotConfigured ? hintId : undefined}
          onClick={onStart}
        >
          Write update
        </Button>
      </div>
    </div>
  )
}

export { StatusUpdateStart }
