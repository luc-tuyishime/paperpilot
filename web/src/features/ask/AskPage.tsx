import { useEffect, useState, type FormEvent } from 'react'
import { AnswerText } from './AnswerText'
import { useAsk } from './useAsk'

export function AskPage() {
  const { phase, answer, sources, cited, grounded, usage, error, ask, stop } = useAsk()
  const [question, setQuestion] = useState('')
  const [selected, setSelected] = useState<number | null>(null)
  const streaming = phase === 'streaming'
  const [slow, setSlow] = useState(false) // no answer yet after a while: the server is waking up
  const waiting = streaming && !answer && sources.length === 0
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [waiting])

  function submit(event: FormEvent) {
    event.preventDefault()
    setSelected(null)
    void ask(question)
  }

  function showSource(n: number) {
    setSelected(n)
    document.getElementById(`source-${n}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }

  return (
    <div className="page">
      <section className="card" aria-labelledby="ask-title">
        <h2 id="ask-title">Ask your papers</h2>
        <form onSubmit={submit}>
          <label htmlFor="question">Question</label>
          <textarea
            id="question"
            rows={3}
            maxLength={1000}
            placeholder="What BLEU score does the Transformer get on English–German?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(e)
            }}
          />
          <div className="actions">
            {streaming ? (
              <button type="button" className="secondary" onClick={stop}>
                Stop
              </button>
            ) : (
              <button type="submit" disabled={question.trim().length < 3}>
                Ask
              </button>
            )}
            <span className="muted hint">⌘/Ctrl + Enter</span>
          </div>
        </form>
      </section>

      {phase !== 'idle' && (
        <section className="card" aria-labelledby="answer-title">
          <h2 id="answer-title">Answer</h2>
          <p className="answer-text" aria-live="polite" aria-busy={streaming}>
            <AnswerText text={answer} sourceCount={sources.length} onCite={showSource} />
            {streaming && <span className="caret" aria-hidden="true" />}
          </p>
          {streaming && !answer && (
            <p className="muted">
              {slow ? 'Waking up the server… this takes up to a minute after a quiet period.' : 'Searching your papers…'}
            </p>
          )}
          {phase === 'stopped' && <p className="muted">Stopped.</p>}
          {grounded === false && (
            <p className="message warn">No passage in your papers supports an answer, so nothing is cited.</p>
          )}
          {error && (
            <p role="alert" className="message error">
              {error}
            </p>
          )}
          {usage && (
            <p className="usage muted">
              {usage.model} · {usage.input_tokens + usage.output_tokens} tokens · {(usage.latency_ms / 1000).toFixed(1)} s
            </p>
          )}
        </section>
      )}

      {sources.length > 0 && (
        <section className="card" aria-labelledby="sources-title">
          <h2 id="sources-title">Sources</h2>
          <ol className="sources">
            {sources.map((s) => {
              const isCited = cited.includes(s.number)
              return (
                <li
                  key={s.number}
                  id={`source-${s.number}`}
                  className={`source${selected === s.number ? ' selected' : ''}${isCited ? ' cited' : ''}`}
                  aria-current={selected === s.number ? 'true' : undefined}
                >
                  <div className="source-head">
                    <span className="source-number">{s.number}</span>
                    <span className="source-title">{s.title}</span>
                    <span className="muted">p. {s.page}</span>
                    <span className="muted score" title="Similarity between your question and this passage">
                      {s.score.toFixed(2)}
                    </span>
                    {isCited && <span className="badge badge-ready">cited</span>}
                  </div>
                  <details open={selected === s.number}>
                    <summary>Show passage</summary>
                    <p className="passage">{s.text}</p>
                  </details>
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </div>
  )
}
