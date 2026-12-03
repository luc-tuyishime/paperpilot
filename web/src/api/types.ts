// Mirrors the FastAPI schemas (app/schemas/document.py). Keep them in sync.

export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed'
export type DocumentSource = 'upload' | 'arxiv'

export interface PaperDocument {
  id: string
  title: string
  source: DocumentSource
  source_ref: string
  status: DocumentStatus
  error: string | null
  num_pages: number | null
  num_chunks: number | null
  created_at: string
}

// Mirrors app/schemas/ask.py.
export interface Source {
  number: number // the [n] the answer uses to cite it
  document_id: string
  title: string
  page: number
  score: number
  text: string
}

export interface Usage {
  provider: string
  model: string
  input_tokens: number
  output_tokens: number
  latency_ms: number
}

/** The events POST /ask/stream sends, in order: sources, token (many), then done or error. */
export type AskEvent =
  | { event: 'sources'; data: Source[] }
  | { event: 'token'; data: { text: string } }
  | { event: 'done'; data: { grounded: boolean; cited: number[]; usage: Usage | null } }
  | { event: 'error'; data: { detail: string } }
