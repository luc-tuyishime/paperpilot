import { useState, type FormEvent } from 'react'
import { getAccessCode, setAccessCode } from '../../api/accessCode'
import { ApiError, api } from '../../api/client'

const ARXIV_ID = /^\d{4}\.\d{4,5}(v\d+)?$/

/** Two ways to add a paper: an arXiv id, or a PDF from the computer. */
export function AddDocument({ onAdded }: { onAdded: () => void }) {
  const [arxivId, setArxivId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  // Shown once the API says a code is needed (public demo); hidden otherwise.
  const [needsCode, setNeedsCode] = useState(false)
  const [code, setCode] = useState(getAccessCode)

  async function run(action: () => Promise<{ title: string }>, reset: () => void) {
    setBusy(true)
    setMessage(null)
    try {
      const document = await action()
      setMessage({ kind: 'ok', text: `Added “${document.title}”. It will be ready in a few seconds.` })
      reset()
      onAdded()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setNeedsCode(true)
        setMessage({ kind: 'error', text: code ? 'That access code is not right.' : e.message })
      } else if (e instanceof ApiError && e.status === 429) {
        setMessage({ kind: 'error', text: e.message })
      } else {
        setMessage({ kind: 'error', text: e instanceof Error ? e.message : 'Something went wrong' })
      }
    } finally {
      setBusy(false)
    }
  }

  function submitArxiv(event: FormEvent) {
    event.preventDefault()
    if (!ARXIV_ID.test(arxivId.trim())) {
      setMessage({ kind: 'error', text: 'Use an arXiv id like 1706.03762' })
      return
    }
    void run(() => api.importArxiv(arxivId), () => setArxivId(''))
  }

  function submitFile(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    void run(() => api.uploadPdf(file), () => setFile(null))
  }

  return (
    <section className="card add-document" aria-labelledby="add-title">
      <h2 id="add-title">Add a paper</h2>
      <div className="add-grid">
        <form onSubmit={submitArxiv}>
          <label htmlFor="arxiv-id">arXiv id</label>
          <div className="row">
            <input
              id="arxiv-id"
              placeholder="1706.03762"
              value={arxivId}
              onChange={(e) => setArxivId(e.target.value)}
              disabled={busy}
            />
            <button type="submit" disabled={busy || !arxivId.trim()}>
              Import
            </button>
          </div>
        </form>
        <form onSubmit={submitFile}>
          <label htmlFor="pdf-file">PDF file</label>
          <div className="row">
            <input
              id="pdf-file"
              type="file"
              accept="application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              disabled={busy}
            />
            <button type="submit" disabled={busy || !file}>
              Upload
            </button>
          </div>
        </form>
      </div>
      {needsCode && (
        <div className="access">
          <label htmlFor="access-code">Access code</label>
          <div className="row">
            <input
              id="access-code"
              type="password"
              autoComplete="off"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setAccessCode(e.target.value.trim())
              }}
            />
          </div>
          <p className="muted hint">Ask the owner of this demo for the code, then import or upload again.</p>
        </div>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={`message ${message.kind}`}>
          {message.text}
        </p>
      )}
    </section>
  )
}
