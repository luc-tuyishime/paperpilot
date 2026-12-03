import { readSse, type SseMessage } from './sse'

function stream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c))
      controller.close()
    },
  })
}

async function collect(chunks: string[]): Promise<SseMessage[]> {
  const out: SseMessage[] = []
  for await (const m of readSse(stream(chunks))) out.push(m)
  return out
}

test('reads several events from one chunk', async () => {
  const messages = await collect(['event: token\ndata: {"text":"Hel"}\n\nevent: token\ndata: {"text":"lo"}\n\n'])
  expect(messages).toEqual([
    { event: 'token', data: '{"text":"Hel"}' },
    { event: 'token', data: '{"text":"lo"}' },
  ])
})

test('waits for the end of an event cut across chunks', async () => {
  const messages = await collect(['event: to', 'ken\ndata: {"te', 'xt":"Hi"}\n', '\nevent: done\ndata: {}\n\n'])
  expect(messages).toEqual([
    { event: 'token', data: '{"text":"Hi"}' },
    { event: 'done', data: '{}' },
  ])
})

test('handles Windows line endings and a last event without its blank line', async () => {
  const messages = await collect(['event: sources\r\ndata: []\r\n\r\n', 'event: done\ndata: {"ok":true}'])
  expect(messages.map((m) => m.event)).toEqual(['sources', 'done'])
})

test('keeps an accented character that is cut between two chunks', async () => {
  const bytes = new TextEncoder().encode('event: token\ndata: {"text":"é"}\n\n')
  const cut = bytes.indexOf(0xc3) + 1 // in the middle of the two bytes of "é"
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(bytes.slice(0, cut))
      c.enqueue(bytes.slice(cut))
      c.close()
    },
  })
  const out: SseMessage[] = []
  for await (const m of readSse(body)) out.push(m)
  expect(JSON.parse(out[0].data)).toEqual({ text: 'é' })
})
