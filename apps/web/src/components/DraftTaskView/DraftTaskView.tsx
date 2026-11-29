import { type FC, useEffect, useRef } from 'react'

import type { DraftTaskProposal as Proposal } from '@devlog/shared'

import { AgentRunDetails } from '@/components/AgentRunDetails/AgentRunDetails'
import { AgentRunning } from '@/components/AgentRunning/AgentRunning'
import { Button } from '@/components/Button/Button'
import { DecomposeClarify } from '@/components/DecomposeClarify/DecomposeClarify'
import { DecomposeError } from '@/components/DecomposeError/DecomposeError'
import { DraftTaskProposal } from '@/components/DraftTaskProposal/DraftTaskProposal'
import { DraftTaskStart } from '@/components/DraftTaskStart/DraftTaskStart'
import type { DraftTaskState } from '@/types/draftTask'
import { findFocusTarget } from '@/utils/decomposeFocus'
import { PHASE_LABELS, getPhaseFocus } from '@/utils/draftTaskState'

import styles from './DraftTaskView.module.scss'

type DraftTaskViewProps = {
  state: DraftTaskState
  maxSteps: number | null
  elapsedSeconds: number
  isNotConfigured: boolean
  onStart: (text: string, isSkippingQuestions: boolean) => void
  onAnswer: (answers: string[]) => void
  onSkipQuestions: () => void
  onRetry: () => void
  onApply: (proposal: Proposal) => void
  onBack: () => void
  onClose: () => void
}

const DraftTaskView: FC<DraftTaskViewProps> = ({
  state,
  maxSteps,
  elapsedSeconds,
  isNotConfigured,
  onStart,
  onAnswer,
  onSkipQuestions,
  onRetry,
  onApply,
  onBack,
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
          <DraftTaskStart
            textError={state.textError}
            isNotConfigured={isNotConfigured}
            onStart={onStart}
            onBack={onBack}
          />
        )}

        {state.phase === 'running' && (
          <div className={styles.actions}>
            <Button onClick={onBack}>Cancel</Button>
          </div>
        )}

        {state.phase === 'clarify' && (
          <>
            <DecomposeClarify
              note="The assistant needs a few answers before it can suggest the task."
              questions={state.questions}
              errors={state.errors}
              onSubmit={onAnswer}
              onSkip={onSkipQuestions}
              onCancel={onBack}
            />
            <AgentRunDetails run={state.run} maxSteps={maxSteps} />
          </>
        )}

        {state.phase === 'proposal' && (
          <>
            <DraftTaskProposal
              proposal={state.proposal}
              onApply={() => onApply(state.proposal)}
              onBack={onBack}
            />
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

export { DraftTaskView }
