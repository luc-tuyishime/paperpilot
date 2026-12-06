import { accessHeaders } from './accessCode'
import { readSse } from './sse'
import type { AskEvent, PaperDocument } from './types'

/**
 * Where the API is.
 * - Local: '/api', forwarded to FastAPI on :8000 by the Vite proxy (vite.config.ts).
 * - Production: VITE_API_BASE, the API's own address (e.g. https://paperpilot-api.onrender.com),
 *   set in the hosting dashboard. The API allows this site with CORS.
 */
const BASE = (import.meta.env.VITE_API_BASE ?? '/api').replace(/\/$/, '')

/** An error the API returned, with a message a person can read. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** FastAPI errors are { detail: "text" } or, for validation, { detail: [{ msg }] }. */
async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    if (body && typeof body === 'object' && 'detail' in body) {
      const detail = (body as { detail: unknown }).detail
      if (typeof detail === 'string') return detail
      if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
    }
  } catch {
    // not JSON: fall through
  }
  return `Request failed (${response.status})`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE}${path}`, init)
  if (!response.ok) throw new ApiError(response.status, await errorMessage(response))
  return (await response.json()) as T
}

export const api = {
  listDocuments: () => request<PaperDocument[]>('/documents'),

  importArxiv: (arxivId: string) =>
    request<PaperDocument>('/documents/arxiv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...accessHeaders() },
      body: JSON.stringify({ arxiv_id: arxivId.trim() }),
    }),

  uploadPdf: (file: File, title?: string) => {
    const form = new FormData()
    form.append('file', file)
    if (title?.trim()) form.append('title', title.trim())
    // No Content-Type header: the browser sets multipart/form-data with its boundary.
    return request<PaperDocument>('/documents', { method: 'POST', body: form, headers: accessHeaders() })
  },

  /** Streams the answer: yields each SSE event as it arrives. Abort with the signal to stop. */
  async *askStream(question: string, signal?: AbortSignal): AsyncGenerator<AskEvent> {
    const response = await fetch(`${BASE}/ask/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
      body: JSON.stringify({ question: question.trim() }),
      signal,
    })
    if (!response.ok) throw new ApiError(response.status, await errorMessage(response))
    if (!response.body) throw new ApiError(response.status, 'The answer stream is empty')
    for await (const message of readSse(response.body)) {
      yield { event: message.event, data: JSON.parse(message.data) } as AskEvent
    }
  },
}
