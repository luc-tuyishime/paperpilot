import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Source } from '../../api/types'
import { AskPage } from './AskPage'

const source = (n: number, title: string): Source => ({
  number: n,
  document_id: `doc-${n}`,
  title,
  page: n + 2,
  score: 0.8 - n / 10,
  text: `Passage ${n} text.`,
})

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

/** A fake /ask/stream: sends the given chunks, and errors out if the request is aborted. */
function mockStream(chunks: string[], { keepOpen = false } = {}) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(encoder.encode(c))
        if (!keepOpen) controller.close()
        init?.signal?.addEventListener('abort', () =>
          controller.error(new DOMException('The request was aborted', 'AbortError')),
        )
      },
    })
    return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function askQuestion(text = 'What BLEU score does the Transformer get?') {
  await userEvent.type(screen.getByLabelText('Question'), text)
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }))
}

afterEach(() => vi.unstubAllGlobals())

test('streams the answer, shows sources, and a citation points at its source', async () => {
  const fetchMock = mockStream([
    sse('sources', [source(1, 'Attention Is All You Need'), source(2, 'BERT')]),
    sse('token', { text: 'The Transformer reaches 28.4 BLEU ' }),
    sse('token', { text: '[1].' }),
    sse('done', {
      grounded: true,
      cited: [1],
      usage: { provider: 'gemini', model: 'gemini-3.5-flash-lite', input_tokens: 900, output_tokens: 40, latency_ms: 930 },
    }),
  ])
  render(<AskPage />)
  await askQuestion()

  expect(await screen.findByText(/28\.4 BLEU/)).toBeInTheDocument()
  expect(screen.getByText('gemini-3.5-flash-lite · 940 tokens · 0.9 s')).toBeInTheDocument()
  expect(screen.getByText('Attention Is All You Need')).toBeInTheDocument()
  expect(screen.getByText('cited')).toBeInTheDocument() // only source 1 is cited

  await userEvent.click(screen.getByRole('button', { name: 'Source 1' }))
  expect(document.getElementById('source-1')).toHaveAttribute('aria-current', 'true')

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/ask/stream')
  expect(JSON.parse(String(init?.body))).toEqual({ question: 'What BLEU score does the Transformer get?' })
})

test('a [n] that matches no source stays plain text', async () => {
  mockStream([sse('sources', [source(1, 'A')]), sse('token', { text: 'See [7].' }), sse('done', { grounded: false, cited: [], usage: null })])
  render(<AskPage />)
  await askQuestion()
  expect(await screen.findByText('See [7].')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Source 7' })).not.toBeInTheDocument()
})

test('a refusal explains that nothing in the papers supports an answer', async () => {
  mockStream([sse('sources', []), sse('token', { text: "I don't know based on the provided papers." }), sse('done', { grounded: false, cited: [], usage: null })])
  render(<AskPage />)
  await askQuestion('Who won the 2026 World Cup?')
  expect(await screen.findByText(/No passage in your papers supports an answer/)).toBeInTheDocument()
  expect(screen.queryByText('Sources')).not.toBeInTheDocument()
})

test('an error event from the model is shown', async () => {
  mockStream([sse('sources', [source(1, 'A')]), sse('error', { detail: 'Gemini is overloaded (503), try again' })])
  render(<AskPage />)
  await askQuestion()
  expect(await screen.findByRole('alert')).toHaveTextContent('Gemini is overloaded (503), try again')
})

test('a validation error from the API is shown in plain words', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: [{ msg: 'String should have at most 1000 characters' }] }), { status: 422 })))
  render(<AskPage />)
  await askQuestion()
  expect(await screen.findByRole('alert')).toHaveTextContent('String should have at most 1000 characters')
})

test('Stop cancels the request while it is streaming', async () => {
  const fetchMock = mockStream([sse('sources', [source(1, 'A')]), sse('token', { text: 'Partial answer' })], { keepOpen: true })
  render(<AskPage />)
  await askQuestion()
  expect(await screen.findByText('Partial answer')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Stop' }))

  expect(await screen.findByText('Stopped.')).toBeInTheDocument()
  expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(screen.getByRole('button', { name: 'Ask' })).toBeEnabled() // ready for the next question
})
