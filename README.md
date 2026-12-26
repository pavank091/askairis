# Airis — PDF AI Assistant (MERN + Gemini + MongoDB Atlas Vector Search)

An interview-ready **Retrieval-Augmented Generation (RAG)** web application built purely with the MERN stack, `@google/genai`, and **MongoDB Atlas Vector Search** — no Python, no separate vector DB, and no black-box LangChain wrapper.

## Upgrading Airis

Use the new client and server together. The npm package files and lockfiles are unchanged. Keep your existing environment files. On a fresh extraction, run `npm ci` once inside each of `server` and `client` before starting them.

- **Sharing.** A link captures the chat title and current messages. Public citations show only numbered PDF labels and pages. Anything written into a message or the title is still visible. Check the preview before sending the link. To publish newer messages, revoke the old link and choose Share again.
- **Old links.** Earlier releases stored live links without a snapshot. Those links return 404 on the upgraded server. Choose Share to issue a new URL after reviewing the current chat. Shut down older server instances during the upgrade so they cannot continue serving live transcripts.
- **Database.** At startup, the server removes explicit null share IDs, ensures the conversation indexes exist and removes references to missing PDFs from saved projects. It keeps real documents and chat history. No manual index drop is needed. As usual, back up the database before upgrading.
- **Verification.** Run `npm run build` in `client` and `npm run test:math` in `server`. With a local MongoDB listening on port 27017, run `node scripts/testWorkspace.js` from `server` to exercise the API. Set `AIRIS_TEST_PORT` for a different local port. This test creates and removes its own temporary database and uses no Gemini calls.

## Features
- **PDF Scope & Drag-and-Drop:** Up to **100 pages** and **10 MB** per PDF (multiple uploads, up to 5 at once, with Retry for failed uploads)
- **Strict File Validation:** Extension + MIME type + `%PDF-` magic-byte check + SHA-256 duplicate protection
- **Async Background Ingestion + Crash Recovery:** Returns `202 Accepted` immediately (`pending` → `processing` → `ready` / `failed`), marks interrupted jobs as `failed` on server restart
- **Hybrid PDF Extraction (Digital + Batched Vision OCR):** `pdf-parse` v2 strips synthetic `-- N of M --` markers; scanned/image PDFs (up to **30 pages**) automatically run batched **Gemini Vision OCR** (6 pages/call, `12288` max tokens) so dense scans don't truncate
- **Custom Plain-JS Chunker:** Paragraph & sentence-aware chunking with word-boundary overlap and exact `pageNumber` tracking
- **Gemini Embeddings & Streaming Chat (`@google/genai`):**
  - `gemini-embedding-001` (**768 dims**) + batched calls with exponential backoff retry for `429`/`503`
  - `gemini-flash-lite-latest` default with auto-fallback (`gemini-3.5-flash-lite`, `gemini-3-flash-preview`)
  - **Live SSE streaming** (`POST /api/chat/ask/stream`) with status indicators & Stop button
- **Hybrid Search (Vector + Keyword + RRF):** Runs Atlas `$vectorSearch` (`userId` + `documentId` pre-filter) and MongoDB `$text` keyword search (does **not** count toward Atlas M0's 3 Search index cap) in parallel, fused with **Reciprocal Rank Fusion (RRF)**
- **Follow-Up Query Rewriting:** Rewrites ambiguous follow-ups (*"What about semester 3?"*) using chat history before retrieval
- **Hallucination Control:** Strict separation of non-authoritative chat history from `PDF_CONTEXT`, score threshold (`RAG_MIN_SCORE`), low temperature (`0.2`), prompt-injection defense, **refusal detection that clears source pills**, and expandable page citations with match-type badges (`Hybrid` / `Keyword`)
- **Deploy-Ready Security & Quotas:** `trust proxy` for cloud rate-limiting, comma-separated multi-origin CORS, JWT + `bcryptjs`, IDOR ownership checks, per-user **PDF cap** (`MAX_DOCS_PER_USER=15`) & **daily question quota** (`MAX_QUESTIONS_PER_DAY=50`) with atomic reservation + failure refund
- **Modern UI + Dark Mode:** Light/dark theme toggle (persisted in `localStorage`), frosted-glass header, drag-and-drop upload zone, copy-answer button, conversation doc-filter restoration, auto-resizing composer, and scroll-to-bottom pill

## Atlas Setup (`ragbot-cluster`)
- **Database:** `ragbot`
- **Collection:** `chunks`
- **Vector Search Index:** `chunk_vector_index` (`embedding`: `768` dims `cosine`; filters: `userId`, `documentId`) — **Status: `READY`**
- **Standard Text Index:** `chunk_text_search` (`text`, `documentName`) — auto-created on server startup via `Chunk.createIndexes()`

## Run Locally
1. Configure `server/.env` (copy from `server/.env.example`):
   - `MONGODB_URI` (keep `/ragbot` right before `?retryWrites=true`)
   - `JWT_SECRET` (random string ≥ 32 chars)
   - `GEMINI_API_KEY`
2. Run verification math/logic checks (no API keys needed):
   ```bash
   cd server && npm run test:math
   ```
3. Start backend & frontend:
   ```bash
   # Terminal 1
   cd server && npm run dev

   # Terminal 2
   cd client && npm run dev
   ```
Open `http://localhost:5173`.

## Cloud Deploy Checklist (Render + Vercel)
- **Backend (Render):**
  - Root Directory: `server` | Build: `npm install` | Start: `npm start`
  - Env vars: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_URL=https://your-app.vercel.app` *(comma-separate multiple origins if needed)*
  - Atlas Network Access: whitelist host outbound IPs (or `0.0.0.0/0` for dynamic free-tier IPs with strong DB password)
- **Frontend (Vercel):**
  - Root Directory: `client` | Build: `npm run build` | Output: `dist`
  - Env var: `VITE_API_URL=https://your-api.onrender.com/api`
