import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { PaperDocument } from '../../api/types'
import { LibraryPage } from './LibraryPage'

function doc(overrides: Partial<PaperDocument>): PaperDocument {
  return {
    id: crypto.randomUUID(),
    title: 'Attention Is All You Need',
    source: 'arxiv',
    source_ref: '1706.03762',
    status: 'ready',
    error: null,
    num_pages: 15,
    num_chunks: 52,
    created_at: '2026-11-22T00:00:00Z',
    ...overrides,
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** A fake backend: answers each call from a queue of handlers matched by method + path. */
function mockApi(routes: Record<string, (init?: RequestInit) => Response>) {
  const calls: { key: string; init?: RequestInit }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const key = `${init?.method ?? 'GET'} ${url}`
      calls.push({ key, init })
      const handler = routes[key]
      if (!handler) throw new Error(`unexpected request ${key}`)
      return handler(init)
    }),
  )
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('lists the documents with their status, pages and chunks', async () => {
  mockApi({
    'GET /api/documents': () =>
      json([
        doc({}),
        doc({ title: 'Broken scan', source: 'upload', source_ref: 'scan.pdf', status: 'failed', error: 'no extractable text', num_pages: null, num_chunks: null }),
      ]),
  })

  render(<LibraryPage />)

  expect(await screen.findByText('Attention Is All You Need')).toBeInTheDocument()
  expect(screen.getByText('arXiv 1706.03762')).toBeInTheDocument()
  expect(screen.getByText('Ready')).toBeInTheDocument()
  expect(screen.getByText('52')).toBeInTheDocument()
  expect(screen.getByText('Failed')).toBeInTheDocument()
  expect(screen.getByText('no extractable text')).toBeInTheDocument()
})

test('importing from arXiv posts the id and refreshes the list', async () => {
  let listed: PaperDocument[] = []
  const calls = mockApi({
    'GET /api/documents': () => json(listed),
    'POST /api/documents/arxiv': () => {
      listed = [doc({ status: 'pending', num_pages: null, num_chunks: null })]
      return json(listed[0], 201)
    },
  })
  render(<LibraryPage />)
  expect(await screen.findByText('No papers yet. Import one above.')).toBeInTheDocument()

  await userEvent.type(screen.getByLabelText('arXiv id'), '1706.03762')
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))

  expect(await screen.findByText('Waiting')).toBeInTheDocument()
  const post = calls.find((c) => c.key === 'POST /api/documents/arxiv')
  expect(JSON.parse(String(post?.init?.body))).toEqual({ arxiv_id: '1706.03762' })
  expect(screen.getByRole('status')).toHaveTextContent('Added “Attention Is All You Need”')
})

test('an invalid arXiv id is caught before calling the API', async () => {
  const calls = mockApi({ 'GET /api/documents': () => json([]) })
  render(<LibraryPage />)
  await screen.findByText('No papers yet. Import one above.')

  await userEvent.type(screen.getByLabelText('arXiv id'), 'not-an-id')
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))

  expect(screen.getByRole('alert')).toHaveTextContent('Use an arXiv id like 1706.03762')
  expect(calls.some((c) => c.key.startsWith('POST'))).toBe(false)
})

test('an API error is shown in plain words', async () => {
  mockApi({
    'GET /api/documents': () => json([]),
    'POST /api/documents/arxiv': () => json({ detail: 'arXiv download failed: timeout' }, 502),
  })
  render(<LibraryPage />)
  await screen.findByText('No papers yet. Import one above.')

  await userEvent.type(screen.getByLabelText('arXiv id'), '1706.03762')
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('arXiv download failed: timeout')
})

test('uploading a PDF sends it as form data', async () => {
  const calls = mockApi({
    'GET /api/documents': () => json([]),
    'POST /api/documents': () => json(doc({ title: 'My paper', source: 'upload' }), 201),
  })
  render(<LibraryPage />)
  await screen.findByText('No papers yet. Import one above.')

  const file = new File(['%PDF-1.4'], 'paper.pdf', { type: 'application/pdf' })
  await userEvent.upload(screen.getByLabelText('PDF file'), file)
  await userEvent.click(screen.getByRole('button', { name: 'Upload' }))

  await screen.findByText(/Added “My paper”/)
  const body = calls.find((c) => c.key === 'POST /api/documents')?.init?.body
  expect(body).toBeInstanceOf(FormData)
  if (body instanceof FormData) expect(body.get('file')).toBeInstanceOf(File)
})

test('polls while a document is processing, and stops once all are ready', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  let status: PaperDocument['status'] = 'processing'
  const calls = mockApi({ 'GET /api/documents': () => json([doc({ status })]) })
  render(<LibraryPage />)
  expect(await screen.findByText('Processing')).toBeInTheDocument()

  status = 'ready'
  await vi.advanceTimersByTimeAsync(2000)
  await waitFor(() => expect(screen.getByText('Ready')).toBeInTheDocument())

  const before = calls.length
  await vi.advanceTimersByTimeAsync(6000)
  expect(calls.length).toBe(before) // nothing in progress: no more requests
})

test('explains what to check when the API is down', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'Bad gateway' }, 502)))
  render(<LibraryPage />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Is the API running on port 8000?')
})
