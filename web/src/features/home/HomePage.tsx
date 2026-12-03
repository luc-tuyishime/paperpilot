import { HowItWorks } from './HowItWorks'

export function HomePage({ onGo }: { onGo: (tab: 'library' | 'ask') => void }) {
  return (
    <div className="home">
      <section className="hero">
        <h1>Ask your research papers. See where every answer comes from.</h1>
        <div className="hero-side">
        <p className="lede">
          PaperPilot reads the papers you add and answers your questions with the exact passages it used. If your
          papers don’t say it, it tells you it doesn’t know.
        </p>
        <div className="hero-actions">
          <button type="button" onClick={() => onGo('library')}>
            Add a paper
          </button>
          <button type="button" className="secondary" onClick={() => onGo('ask')}>
            Ask a question
          </button>
        </div>
        </div>
      </section>

      <HowItWorks />
    </div>
  )
}
