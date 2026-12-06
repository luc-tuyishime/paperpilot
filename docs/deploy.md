# Deploy PaperPilot for free

```
                    ┌──────────────── free ────────────────┐
Browser ──▶ Vercel (React)          paperpilot.vercel.app
   │
   └──────▶ Render (FastAPI)        paperpilot-api.onrender.com
               ├──▶ Neon            PostgreSQL (documents, agent memory)
               ├──▶ Qdrant Cloud    vectors
               └──▶ Gemini API      embeddings + answers
```

The browser calls the API **directly** (not through Vercel), so streamed answers (SSE) and the
free server's slow wake-up are never cut by a proxy. The API only accepts calls from your Vercel
address (CORS).

**What's different from local:**

| | Local | Online |
|---|---|---|
| Embeddings | Ollama (`nomic-embed-text`) | Gemini (`gemini-embedding-001`, 768 numbers) |
| Qdrant collection | `chunks` | `chunks_gemini_768` (vectors from two models can't be mixed) |
| Protection | none | rate limit (10 POST/min per visitor) + access code to add papers |

Why Gemini for embeddings: Ollama's model needs about 1 GB of RAM, and Render's free server has
512 MB. The API itself uses about 200 MB.

---

## 0. Before you start

- Merge your work into `main` and push it to GitHub. Render and Vercel deploy from GitHub.
- **Create a new Gemini API key for production** (Google AI Studio → API keys). Don't reuse a key
  that has ever been pasted somewhere (a chat, a screenshot, a video).
- Choose an **access code** (a long random phrase). Only people with it can add papers.

Write the values down in a password manager, never in the repo.

## 1. PostgreSQL on Neon

1. Sign up at **neon.com** with GitHub (no card).
2. **New project** → name `paperpilot`, Postgres 17, region **AWS US East (Ohio)** (close to Render).
3. On the dashboard: **Connect** → turn **Connection pooling off** (direct connection) →
   copy the string. It looks like
   `postgresql://user:password@ep-xxx.us-east-2.aws.neon.tech/neondb?sslmode=require`.

The app adds the `+psycopg` driver itself, and the tables are created automatically on the first
start (`alembic upgrade head`).

## 2. Qdrant Cloud

1. Sign up at **cloud.qdrant.io** (no card).
2. **Create cluster** → **Free** → AWS, **us-east-1**.
3. Copy the **cluster URL** (`https://xxxx.us-east-1-0.aws.cloud.qdrant.io:6333`) and create an
   **API key** (shown once: copy it now).

⚠️ A free cluster that isn't used for a week is suspended (resume it in the Qdrant console), and
deleted after 4 weeks. Open your demo from time to time.

## 3. The API on Render

1. Sign up at **render.com** with GitHub.
2. **New → Blueprint** → pick your `paperpilot` repo. Render finds `render.yaml`.
3. Fill in the secrets it asks for:

   | Variable | Value |
   |---|---|
   | `PAPERPILOT_DATABASE_URL` | the Neon string |
   | `PAPERPILOT_QDRANT_URL` | the Qdrant cluster URL |
   | `PAPERPILOT_QDRANT_API_KEY` | the Qdrant API key |
   | `PAPERPILOT_GEMINI_API_KEY` | your new Gemini key |
   | `PAPERPILOT_CORS_ORIGINS` | `http://localhost:5173` for now (Vercel's address comes in step 5) |
   | `PAPERPILOT_ACCESS_CODE` | your access code |

4. **Apply**. The first build takes a few minutes. When it's live, open
   `https://paperpilot-api.onrender.com/health` → `{"status":"ok",...,"environment":"production"}`.

## 4. The front end on Vercel

1. Sign up at **vercel.com** with GitHub.
2. **Add New → Project** → import `paperpilot`.
3. **Root Directory: `web`** (important). Framework: Vite (detected).
4. **Environment Variables**: `VITE_API_BASE` = `https://paperpilot-api.onrender.com`
   (your Render address, no `/` at the end).
5. **Deploy**. You get an address like `https://paperpilot-xxxx.vercel.app`.
   To get `paperpilot.vercel.app`: Project → Settings → Domains → edit the `.vercel.app` name
   (if it's free).

## 5. Connect the two

Back on Render → `paperpilot-api` → **Environment** → set `PAPERPILOT_CORS_ORIGINS` to your
Vercel address, e.g. `https://paperpilot.vercel.app` (no `/` at the end; several addresses:
separate them with commas). **Save** → Render redeploys.

## 6. Try it

1. Open your Vercel address. The first load can take up to a minute ("Waking up the server…").
2. **Library** → import `1706.03762`. The access code field appears: type your code, click
   **Import** again. Waiting → Processing → Ready.
3. **Ask** → "What BLEU score does the Transformer get?" → streamed answer with `[1]`.

Each push to `main` redeploys both automatically.

---

## When something goes wrong

| What you see | Why | Fix |
|---|---|---|
| Browser console: *blocked by CORS policy* | `PAPERPILOT_CORS_ORIGINS` doesn't match the site exactly | Same address, `https`, no `/` at the end |
| First request takes ~1 min | Render's free server sleeps after 15 min without traffic | Normal on the free plan |
| Paper **Failed**: *gemini embeddings 400: API key not valid* | Wrong or empty key on Render | Fix `PAPERPILOT_GEMINI_API_KEY` |
| Paper **Failed**: *gemini embeddings 429* | Free Gemini quota used up for now | Wait a minute and **re-ingest** |
| Paper **Failed**: *holds 768-number vectors, but the embedder makes …* | The collection was made with another model or size | Use a new `PAPERPILOT_QDRANT_COLLECTION` |
| API logs: Qdrant *403 / Unauthorized* | Wrong Qdrant API key | Create a new key in the Qdrant console |
| Everything fails after a quiet week | Qdrant cluster suspended | Resume it in the Qdrant console |
| *Too many requests. Try again in N seconds.* | The rate limit (10 POST/min per visitor) | Wait, or raise `PAPERPILOT_RATE_LIMIT_PER_MINUTE` |
| Re-ingesting an **uploaded** PDF fails after a while | Render's free disk is wiped on restart | Upload it again (arXiv papers download again by themselves) |

## Talking points

- **Why the browser calls the API directly:** a proxy in between can buffer a stream or cut a
  long request; CORS limited to one origin is simple and explicit.
- **Why a rate limit and an access code:** a public demo spends my Gemini quota; the limit stops
  one visitor or a bot from using all of it, the code keeps writes to people I trust. Reads stay
  open.
- **Why a new Qdrant collection for Gemini:** similarity only means something between vectors
  from the same model; the API refuses to mix sizes with a clear error.
- **What I'd change with a budget:** a paid instance (no sleep, persistent disk), the rate limit in
  Redis (shared by several servers), and object storage (S3) for uploaded PDFs.
