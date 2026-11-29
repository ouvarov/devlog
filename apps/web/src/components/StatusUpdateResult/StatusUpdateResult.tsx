import { type FC, useId, useRef, useState } from 'react'

import type { StatusUpdate } from '@devlog/shared'

import { Badge } from '@/components/Badge/Badge'
import { Button } from '@/components/Button/Button'
import { StatusUpdateBasis } from '@/components/StatusUpdateBasis/StatusUpdateBasis'
import { UPDATE_TONE_BADGES, UPDATE_TONE_LABELS } from '@/config/taskDisplay'
import type { CopyState } from '@/types/statusUpdate'
import { copyOrSelect } from '@/utils/clipboard'
import { COPY_STATUS_TEXT } from '@/utils/statusUpdate'

import styles from './StatusUpdateResult.module.scss'

type StatusUpdateResultProps = {
  update: StatusUpdate
  onRunAgain: () => void
  onClose: () => void
}

type CopyAttempt = {
  state: CopyState
  count: number
}

const MESSAGE_ROWS = 8

const StatusUpdateResult: FC<StatusUpdateResultProps> = ({ update, onRunAgain, onClose }) => {
  const [copy, setCopy] = useState<CopyAttempt>({ state: 'idle', count: 0 })
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const messageId = useId()
  const copyStatusId = useId()

  const handleCopy = async () => {
    const state = await copyOrSelect(update.message, messageRef.current)
    setCopy((previous) => ({ state, count: previous.count + 1 }))
  }

  return (
    <section className={styles.result}>
      <div className={styles.tone}>
        <Badge tone={UPDATE_TONE_BADGES[update.tone]}>{UPDATE_TONE_LABELS[update.tone]}</Badge>
        <p className={styles.reason}>{update.toneReason}</p>
      </div>

      <div className={styles.field}>
        <label htmlFor={messageId} className={styles.label}>
          Message
        </label>
        <textarea
          ref={messageRef}
          id={messageId}
          className={styles.message}
          rows={MESSAGE_ROWS}
          readOnly
          value={update.message}
          aria-describedby={copy.state === 'failed' ? copyStatusId : undefined}
        />
        <p id={copyStatusId} className={styles.copyStatus} aria-live="polite">
          {/* a new node on every attempt, so a screen reader announces a repeated line again */}
          <span key={copy.count}>{COPY_STATUS_TEXT[copy.state]}</span>
        </p>
      </div>

      <StatusUpdateBasis basis={update.basis} />

      <div className={styles.actions}>
        <Button onClick={onClose}>Close</Button>
        <Button onClick={onRunAgain}>Run again</Button>
        <Button variant="primary" data-phase-focus onClick={() => void handleCopy()}>
          Copy
        </Button>
      </div>
    </section>
  )
}

export { StatusUpdateResult }
