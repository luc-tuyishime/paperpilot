import { useEffect, useState } from 'react'
import { SketchScene } from './SketchScene'

const STEPS = [
  { title: 'Add a paper', text: 'PaperPilot cuts it into small passages and files them in your library, each saved as numbers that capture its meaning.' },
  { title: 'Ask a question', text: 'Your question is turned into numbers the same way.' },
  { title: 'It finds the passage', text: 'It compares meanings: the closest passage wins. It only searches the papers you added.' },
  { title: 'You get the answer and its source', text: 'Each [1] points to the exact passage and page. No passage, no answer.' },
]
const STEP_MS = 4200

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/**
 * The 4 steps of PaperPilot, played on a tiny paper page.
 * Plays by itself; clicking a step jumps to it and stops the autoplay.
 * With "reduce motion" on, it shows the last step and never moves on its own.
 */
export function HowItWorks() {
  const [reduced] = useState(prefersReducedMotion)
  const [step, setStep] = useState(reduced ? STEPS.length - 1 : 0)
  const [playing, setPlaying] = useState(!reduced)
  const [cycle, setCycle] = useState(0)

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setStep((s) => {
        if (s === STEPS.length - 1) setCycle((c) => c + 1) // back to the start: redraw the paper
        return (s + 1) % STEPS.length
      })
    }, STEP_MS)
    return () => clearInterval(timer)
  }, [playing])

  return (
    <figure className="how" data-step={step} aria-label="How PaperPilot works">
      <div className="stage">
        <SketchScene key={cycle} step={step} />
      </div>

      <figcaption>
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                className={`step${i === step ? ' current' : ''}${i < step ? ' past' : ''}`}
                aria-current={i === step ? 'step' : undefined}
                onClick={() => {
                  setStep(i)
                  setPlaying(false)
                }}
              >
                <span className="step-n">{i + 1}</span>
                <strong>{s.title}</strong>
              </button>
            </li>
          ))}
        </ol>
        <div className="step-caption">
          <p aria-live="polite">{STEPS[step].text}</p>
          {!reduced && (
            <button type="button" className="link" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
      </figcaption>
    </figure>
  )
}
