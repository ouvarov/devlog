'use client'

import { type FC, useState } from 'react'

import { Button } from '@/components/Button/Button'
import { StatusUpdateDialog } from '@/components/StatusUpdateDialog/StatusUpdateDialog'

type StatusUpdateButtonProps = {
  taskId: number
}

const StatusUpdateButton: FC<StatusUpdateButtonProps> = ({ taskId }) => {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Status update</Button>
      <StatusUpdateDialog taskId={taskId} isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}

export { StatusUpdateButton }
