'use client'

import type { FC } from 'react'

import { Dialog } from '@/components/Dialog/Dialog'
import { StatusUpdateView } from '@/components/StatusUpdateView/StatusUpdateView'
import { useAgentsInfo } from '@/hooks/useAgentsInfo'
import { useElapsedSeconds } from '@/hooks/useElapsedSeconds'
import { useStatusUpdate } from '@/hooks/useStatusUpdate'
import { getMaxSteps } from '@/utils/agents'

type StatusUpdateDialogProps = {
  taskId: number
  isOpen: boolean
  onClose: () => void
}

const StatusUpdateDialog: FC<StatusUpdateDialogProps> = ({ taskId, isOpen, onClose }) => {
  const statusUpdate = useStatusUpdate(taskId)
  const { data: agentsInfo } = useAgentsInfo()
  const { state } = statusUpdate
  const elapsedSeconds = useElapsedSeconds(state.phase === 'running' ? state.startedAt : null)

  const handleClose = () => {
    statusUpdate.reset()
    onClose()
  }

  return (
    <Dialog isOpen={isOpen} heading="Status update" onClose={handleClose}>
      <StatusUpdateView
        state={state}
        maxSteps={getMaxSteps(agentsInfo, 'status-update')}
        elapsedSeconds={elapsedSeconds}
        isNotConfigured={agentsInfo?.isConfigured === false}
        onStart={statusUpdate.start}
        onRetry={statusUpdate.retry}
        onClose={handleClose}
      />
    </Dialog>
  )
}

export { StatusUpdateDialog }
