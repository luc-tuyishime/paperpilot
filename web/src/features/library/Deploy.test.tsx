import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LibraryPage } from './LibraryPage'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
})

test('asks for the access code when the demo needs one, then sends it', async () => {
  const sent: (string | null)[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/documents' && !init?.method) return json([])
      const code = new Headers(init?.headers).get('X-Access-Code')
      sent.push(code)
      return code === 's3cret'
        ? json({ id: '1', title: 'BERT', source: 'arxiv', source_ref: '1810.04805', status: 'pending', error: null, num_pages: null, num_chunks: null, created_at: '' }, 201)
        : json({ detail: 'This demo needs an access code to add or change papers.' }, 401)
    }),
  )
  render(<LibraryPage />)
  await screen.findByText('No papers yet. Import one above.')
  expect(screen.queryByLabelText('Access code')).not.toBeInTheDocument() // hidden until needed

  await userEvent.type(screen.getByLabelText('arXiv id'), '1810.04805')
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('needs an access code')

  await userEvent.type(screen.getByLabelText('Access code'), 's3cret')
  expect(screen.getByLabelText('arXiv id')).toHaveValue('1810.04805') // kept after the error
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Added “BERT”')
  expect(sent).toEqual([null, 's3cret'])
  expect(localStorage.getItem('paperpilot.accessCode')).toBe('s3cret') // typed only once
})

test('a rate-limit answer is shown as it is', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method ? json({ detail: 'Too many requests. Try again in 42 seconds.' }, 429) : json([]),
    ),
  )
  render(<LibraryPage />)
  await screen.findByText('No papers yet. Import one above.')
  await userEvent.type(screen.getByLabelText('arXiv id'), '1810.04805')
  await userEvent.click(screen.getByRole('button', { name: 'Import' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 42 seconds')
})

test('explains the wait when the free server is waking up', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {}))) // never answers
  render(<LibraryPage />)
  expect(screen.getByRole('status')).toHaveTextContent('Loading…')
  await act(() => vi.advanceTimersByTimeAsync(4000))
  expect(screen.getByRole('status')).toHaveTextContent('Waking up the server')
})
