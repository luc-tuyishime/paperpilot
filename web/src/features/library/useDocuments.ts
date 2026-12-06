import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { PaperDocument } from '../../api/types'

const POLL_MS = 2000

/** Loads the documents and refreshes them every 2 s while any is still being ingested. */
export function useDocuments() {
  const [documents, setDocuments] = useState<PaperDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [slow, setSlow] = useState(false) // the first load takes long: the free server is waking up

  const refresh = useCallback(async () => {
    try {
      setDocuments(await api.listDocuments())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load documents')
    } finally {
      setLoading(false)
    }
  }, [])

  // First load. State is only set when the request answers (not synchronously in the effect),
  // and a late answer after unmount is ignored.
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => setSlow(true), 4000)
    api
      .listDocuments()
      .then((docs) => {
        if (!cancelled) setDocuments(docs)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load documents')
      })
      .finally(() => {
        clearTimeout(timer)
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [])

  // Poll only while something is in progress, so an idle page makes no requests.
  const inProgress = documents.some((d) => d.status === 'pending' || d.status === 'processing')
  useEffect(() => {
    if (!inProgress) return
    const timer = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(timer)
  }, [inProgress, refresh])

  return { documents, loading, slow, error, refresh }
}
