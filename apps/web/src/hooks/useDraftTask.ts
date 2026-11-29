import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useReducer, useState } from 'react'

import type { DraftTaskRequest } from '@devlog/shared'

import { runDraftTask } from '@/api/agents'
import { invalidateAgentsIfNotConfigured } from '@/api/invalidateAgents'
import { getDecomposeErrorView } from '@/utils/decompose'
import { toClarifiedRequest, toSkipRequest, toStartRequest } from '@/utils/draftTask'
import { IDLE_STATE, draftTaskReducer } from '@/utils/draftTaskState'
import { createRunSession, settleUnlessAborted } from '@/utils/runSession'

const useDraftTask = () => {
  const [state, dispatch] = useReducer(draftTaskReducer, IDLE_STATE)
  const queryClient = useQueryClient()
  const [session] = useState(createRunSession)

  const run = (request: DraftTaskRequest) => {
    const signal = session.start()
    dispatch({ type: 'started', request, startedAt: Date.now() })

    return settleUnlessAborted(signal, runDraftTask(request, signal), {
      onValue: (response) => dispatch({ type: 'answered', response }),
      onError: (error) => {
        if (error instanceof Error) void invalidateAgentsIfNotConfigured(queryClient, error)
        dispatch({ type: 'failed', error: getDecomposeErrorView(error) })
      },
    })
  }

  const start = (text: string, isSkippingQuestions: boolean) => {
    const request = toStartRequest(text, isSkippingQuestions)
    if (request.success) void run(request.data)
    else dispatch({ type: 'text-invalid', error: request.errors })
  }

  const answer = (answers: string[]) => {
    if (state.phase !== 'clarify') return
    const request = toClarifiedRequest(state.request.text, state.questions, answers)
    if (request.success) void run(request.data)
    else dispatch({ type: 'answers-invalid', errors: request.errors })
  }

  const skipQuestions = () => {
    if (state.phase === 'clarify') void run(toSkipRequest(state.request.text))
  }

  const retry = () => {
    if (state.phase === 'error') void run(state.request)
  }

  useEffect(() => () => session.close(), [session])

  return { state, start, answer, skipQuestions, retry }
}

export { useDraftTask }
