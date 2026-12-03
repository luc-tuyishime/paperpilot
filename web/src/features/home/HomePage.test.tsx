import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../../App'
import { HowItWorks } from './HowItWorks'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('the home page says what the app does and leads to the two actions', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { headers: { 'Content-Type': 'application/json' } })))
  render(<App />)

  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ask your research papers')
  expect(screen.getByText(/tells you it doesn’t know/)).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Ask a question' }))
  expect(screen.getByLabelText('Question')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'How it works' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add a paper' }))
  expect(screen.getByLabelText('arXiv id')).toBeInTheDocument()
})

test('the animation moves through the 4 steps by itself', () => {
  vi.useFakeTimers()
  render(<HowItWorks />)
  const current = () => screen.getByRole('button', { current: 'step' })

  expect(current()).toHaveTextContent('Add a paper')
  act(() => vi.advanceTimersByTime(4200))
  expect(current()).toHaveTextContent('Ask a question')
  act(() => vi.advanceTimersByTime(4200 * 2))
  expect(current()).toHaveTextContent('You get the answer and its source')
  act(() => vi.advanceTimersByTime(4200))
  expect(current()).toHaveTextContent('Add a paper') // loops
})

test('clicking a step shows it and stops the autoplay', async () => {
  render(<HowItWorks />)
  await userEvent.click(screen.getByRole('button', { name: /It finds the passage/ }))
  expect(screen.getByRole('button', { current: 'step' })).toHaveTextContent('It finds the passage')
  expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
})

test('with reduced motion it shows the last step and does not autoplay', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }))
  render(<HowItWorks />)
  expect(screen.getByRole('button', { current: 'step' })).toHaveTextContent('You get the answer and its source')
  expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
})
