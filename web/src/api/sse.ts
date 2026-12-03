/**
 * Reads a Server-Sent Events stream from a fetch() response body.
 *
 * Why not EventSource? It only does GET, and /ask/stream is a POST (the question is in the body).
 *
 * The SSE format is plain text. Each event is a few "field: value" lines, and a blank line ends it:
 *
 *   event: token
 *   data: {"text": "Hello"}
 *
 * The network can cut the text anywhere, even in the middle of a line, so we keep a buffer
 * and only parse an event once its blank line has arrived.
 */
export interface SseMessage {
  event: string
  data: string
}

export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseMessage> {
  const reader = body.getReader()
  const decoder = new TextDecoder() // stream: true keeps a multi-byte character cut between chunks
  let buffer = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')

      let end = buffer.indexOf('\n\n')
      while (end !== -1) {
        const message = parse(buffer.slice(0, end))
        if (message) yield message
        buffer = buffer.slice(end + 2)
        end = buffer.indexOf('\n\n')
      }
    }
    const last = parse(buffer) // a final event without its blank line
    if (last) yield last
  } finally {
    reader.releaseLock()
  }
}

function parse(block: string): SseMessage | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
  }
  return data.length ? { event, data: data.join('\n') } : null
}
