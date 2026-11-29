import { type FC, useEffect, useRef } from 'react'

import { AgentRunDetails } from '@/components/AgentRunDetails/AgentRunDetails'
import { AgentRunning } from '@/components/AgentRunning/AgentRunning'
import { Button } from '@/components/Button/Button'
import { DecomposeError } from '@/components/DecomposeError/DecomposeError'
import { StatusUpdateResult } from '@/components/StatusUpdateResult/StatusUpdateResult'
import { StatusUpdateStart } from '@/components/StatusUpdateStart/StatusUpdateStart'
import type { StatusUpdateState } from '@/types/statusUpdate'
import { findFocusTarget } from '@/utils/decomposeFocus'
import { PHASE_LABELS, getPhaseFocus } from '@/utils/statusUpdateState'

import styles from './StatusUpdateView.module.scss'

type StatusUpdateViewProps = {
  state: StatusUpdateState
  maxSteps: number | null
  elapsedSeconds: number
  isNotConfigured: boolean
  onStart: () => void
  onRetry: () => void
  onClose: () => void
}

const StatusUpdateView: FC<StatusUpdateViewProps> = ({
  state,
  maxSteps,
  elapsedSeconds,
  isNotConfigured,
  onStart,
  onRetry,
  onClose,
}) => {
  const phaseRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = phaseRef.current
    const focus = getPhaseFocus(state)
    if (!container || focus === 'none') return
    findFocusTarget(container, focus).focus()
  }, [state])

  return (
    <div className={styles.view}>
      <AgentRunning
        isRunning={state.phase === 'running'}
        elapsedSeconds={elapsedSeconds}
        maxSteps={maxSteps}
      />

      <div
        key={state.phase}
        ref={phaseRef}
        className={styles.phase}
        tabIndex={state.phase === 'idle' ? undefined : -1}
        role="group"
        aria-label={PHASE_LABELS[state.phase]}
      >
        {state.phase === 'idle' && (
          <StatusUpdateStart
            isNotConfigured={isNotConfigured}
            onStart={onStart}
            onCancel={onClose}
          />
        )}

        {state.phase === 'running' && (
          <div className={styles.actions}>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        )}

        {state.phase === 'update' && (
          <>
            <StatusUpdateResult update={state.update} onRunAgain={onStart} onClose={onClose} />
            <AgentRunDetails run={state.run} maxSteps={maxSteps} />
          </>
        )}

        {state.phase === 'error' && (
          <DecomposeError error={state.error} onRetry={onRetry} onClose={onClose} />
        )}
      </div>
    </div>
  )
}

export { StatusUpdateView }
