'use client'

import type { FC } from 'react'

import type { DraftTaskProposal } from '@devlog/shared'

import { DraftTaskView } from '@/components/DraftTaskView/DraftTaskView'
import { useAgentsInfo } from '@/hooks/useAgentsInfo'
import { useDraftTask } from '@/hooks/useDraftTask'
import { useElapsedSeconds } from '@/hooks/useElapsedSeconds'
import { getMaxSteps } from '@/utils/agents'

type DraftTaskPanelProps = {
  onApply: (proposal: DraftTaskProposal) => void
  onBack: () => void
  onClose: () => void
}

const DraftTaskPanel: FC<DraftTaskPanelProps> = ({ onApply, onBack, onClose }) => {
  const draftTask = useDraftTask()
  const { data: agentsInfo } = useAgentsInfo()
  const { state } = draftTask
  const elapsedSeconds = useElapsedSeconds(state.phase === 'running' ? state.startedAt : null)

  return (
    <DraftTaskView
      state={state}
      maxSteps={getMaxSteps(agentsInfo, 'draft-task')}
      elapsedSeconds={elapsedSeconds}
      isNotConfigured={agentsInfo?.isConfigured === false}
      onStart={draftTask.start}
      onAnswer={draftTask.answer}
      onSkipQuestions={draftTask.skipQuestions}
      onRetry={draftTask.retry}
      onApply={onApply}
      onBack={onBack}
      onClose={onClose}
    />
  )
}

export { DraftTaskPanel }
