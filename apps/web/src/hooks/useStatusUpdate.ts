import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useReducer, useState } from 'react'

import type { StatusUpdateRequest } from '@devlog/shared'

import { runStatusUpdate } from '@/api/agents'
import { invalidateAgentsIfNotConfigured } from '@/api/invalidateAgents'
import { getDecomposeErrorView } from '@/utils/decompose'
import { createRunSession, settleUnlessAborted } from '@/utils/runSession'
import { IDLE_STATE, statusUpdateReducer } from '@/utils/statusUpdateState'

const useStatusUpdate = (taskId: number) => {
  const [state, dispatch] = useReducer(statusUpdateReducer, IDLE_STATE)
  const queryClient = useQueryClient()
  const [session] = useState(createRunSession)

  const run = (request: StatusUpdateRequest) => {
    const signal = session.start()
    dispatch({ type: 'started', request, startedAt: Date.now() })

    return settleUnlessAborted(signal, runStatusUpdate(request, signal), {
      onValue: (response) => dispatch({ type: 'answered', response }),
      onError: (error) => {
        if (error instanceof Error) void invalidateAgentsIfNotConfigured(queryClient, error)
        dispatch({ type: 'failed', error: getDecomposeErrorView(error) })
      },
    })
  }

  const start = () => void run({ taskId })

  const retry = () => {
    if (state.phase === 'error') void run(state.request)
  }

  const reset = () => {
    session.close()
    dispatch({ type: 'reset' })
  }

  useEffect(() => () => session.close(), [session])

  return { state, start, retry, reset }
}

export { useStatusUpdate }
