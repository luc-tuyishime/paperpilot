import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../api/client'
import type { Source, Usage } from '../../api/types'

export type AskPhase = 'idle' | 'streaming' | 'done' | 'stopped' | 'error'

export interface AskState {
  phase: AskPhase
  answer: string
  sources: Source[]
  cited: number[]
  grounded: boolean | null // known only once the "done" event arrives
  usage: Usage | null
  error: string | null
}

const EMPTY: AskState = {
  phase: 'idle', answer: '', sources: [], cited: [], grounded: null, usage: null, error: null,
}

/** Sends a question to /ask/stream and builds the answer as the tokens arrive. */
export function useAsk() {
  const [state, setState] = useState<AskState>(EMPTY)
  const controller = useRef<AbortController | null>(null)

  const ask = useCallback(async (question: string) => {
    controller.current?.abort() // a new question cancels the one still streaming
    const current = new AbortController()
    controller.current = current
    setState({ ...EMPTY, phase: 'streaming' })

    try {
      for await (const message of api.askStream(question, current.signal)) {
        switch (message.event) {
          case 'sources':
            setState((s) => ({ ...s, sources: message.data }))
            break
          case 'token':
            setState((s) => ({ ...s, answer: s.answer + message.data.text }))
            break
          case 'done':
            setState((s) => ({ ...s, phase: 'done', ...message.data }))
            break
          case 'error':
            setState((s) => ({ ...s, phase: 'error', error: message.data.detail }))
            break
        }
      }
    } catch (e) {
      if (current.signal.aborted) {
        setState((s) => (controller.current === current ? { ...s, phase: 'stopped' } : s))
        return
      }
      setState((s) => ({ ...s, phase: 'error', error: e instanceof Error ? e.message : 'Something went wrong' }))
    }
  }, [])

  const stop = useCallback(() => controller.current?.abort(), [])

  useEffect(() => () => controller.current?.abort(), []) // leaving the page stops the stream

  return { ...state, ask, stop }
}
