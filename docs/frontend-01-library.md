# Front end, step 1 — the Library screen

React + TypeScript with Vite. This first screen lets you add papers (arXiv id or PDF) and
watch their status change from Waiting → Processing → Ready, without refreshing the page.

```
Browser (localhost:5173) ──/api/...──▶ Vite dev server ──proxy──▶ FastAPI (localhost:8000)
```

The browser only talks to Vite, which forwards `/api/...` to FastAPI. Same origin for the
browser, so FastAPI needs no CORS settings.

## Run it

```bash
# 1. the API, as usual (Docker Desktop open)
docker compose up -d postgres qdrant
uv run uvicorn app.main:app --reload

# 2. the front end, in a second terminal
cd web
npm install          # first time only
npm run dev          # → http://localhost:5173
```

Try it: import `1810.04805` (BERT). It appears as **Waiting**, then **Processing**, then **Ready**
with its pages and chunks, by itself.

## Checks (same as CI)

```bash
cd web
npx oxlint src       # lint
npm run typecheck    # TypeScript
npm test             # 7 tests, fetch mocked: no API needed
npx vite build       # production build
```

## Read, in this order

1. `src/api/types.ts`: the TypeScript shape of a document, mirroring the FastAPI schema.
2. `src/api/client.ts`: one small typed client. Errors from FastAPI (`{"detail": ...}`) become
   readable messages.
3. `src/features/library/useDocuments.ts`: loads the list, and **polls every 2 s only while a paper
   is pending or processing**. An idle page makes no requests.
4. `src/features/library/AddDocument.tsx`: the two forms. The arXiv id is checked in the browser
   before calling the API.
5. `src/features/library/LibraryPage.tsx`: the table and the empty, loading and error states.
6. `src/features/library/LibraryPage.test.tsx`: tests with a fake backend (`fetch` mocked).

## Talking points

- **Why polling and not WebSockets?** Ingestion takes seconds and only one user watches it.
  Polling every 2 s, only while something is in progress, is the simplest thing that works.
  With many users, I'd push status updates (SSE) instead.
- **Why a proxy?** No CORS configuration, and the front end calls `/api/...` the same way in
  development and in production (behind one domain).
- **Tests without the backend:** `fetch` is mocked, so the tests are fast and deterministic;
  the API has its own tests.

Next: the **Ask** screen (streamed answer with clickable sources).
