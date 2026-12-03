# Front end, step 2 — the Ask screen

Type a question about your papers. The answer appears word by word, each `[n]` becomes a small
button, and clicking it opens source n with the exact passage the model used.

## Run it

Same as step 1: the API on 8000, then `cd web && npm run dev` → http://localhost:5173 → **Ask** tab.
Import a paper first (Library tab) and wait until it is **Ready**.

## How the stream works

```
Browser ── POST /api/ask/stream ──▶ Vite proxy ──▶ FastAPI
        ◀── event: sources  (the passages found, before any text)
        ◀── event: token    (a few words, many times)
        ◀── event: done     (grounded? which [n] were cited, tokens, latency)
        ◀── event: error    (only if the model fails)
```

- **Why not `EventSource`?** It only does GET. Our question goes in a POST body, so we use
  `fetch` and read `response.body` ourselves (`src/api/sse.ts`).
- **Chunks are cut anywhere.** The network can split an event in the middle of a line, or even
  in the middle of an accented letter. The reader keeps a buffer and only parses an event once
  its blank line has arrived; `TextDecoder` with `stream: true` keeps split characters intact.
- **Stop.** An `AbortController` cancels the request. Asking a new question also cancels the
  previous one, and leaving the page stops the stream.

## Read, in this order

1. `src/api/types.ts`: `Source`, `Usage` and `AskEvent` (one type per SSE event).
2. `src/api/sse.ts`: the SSE reader (about 40 lines).
3. `src/api/client.ts`: `askStream()`, an async generator that yields typed events.
4. `src/features/ask/useAsk.ts`: builds the answer as tokens arrive; phases idle → streaming →
   done / stopped / error.
5. `src/features/ask/AnswerText.tsx`: turns `[n]` into buttons, only when source n exists.
6. `src/features/ask/AskPage.tsx`: the form, the answer, the source cards.

## Checks

```bash
cd web
npx oxlint src && npm run typecheck && npm test && npx vite build   # 17 tests
```

The tests use a fake streaming backend: several events in one chunk, an event cut across
chunks, an accented letter cut in two, a refusal, a model error, a 422, and Stop.

## Talking points

- **Show sources before the answer.** The API sends them first, so the user sees what the
  answer will be based on, and a refusal ("I don't know") comes with no sources at all.
- **The UI never trusts a citation blindly.** `[7]` with only 3 sources stays plain text.
- **Grounded or not** comes from the server's check, not from the front end.

Next: the **Agent** screen (chat with memory via `thread_id`, and the tool steps it took).
