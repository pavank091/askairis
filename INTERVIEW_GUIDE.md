# DocMind RAG — Interview Preparation Guide (Hinglish)

> **Goal:** Line-by-line code yaad karne ki zaroorat nahi — sirf **What / Why / How / Trade-offs / Scaling** samjho.

---

## 1. 30-Second Pitch
> *"Maine **DocMind RAG** banaya hai — ek full-stack MERN PDF AI assistant (up to 100 pages/PDF) jo **live streaming answers** aur **exact page-number citations** deta hai. Retrieval ke liye maine **Hybrid Search** banaya hai (**MongoDB Atlas `$vectorSearch`** + MongoDB **`$text` keyword search** fused via **Reciprocal Rank Fusion**), aur scanned PDFs ke liye **automatic batched Gemini Vision OCR** fallback add kiya hai. Per-user quotas, `userId` pre-filtering, follow-up query rewriting, aur strict hallucination controls included hain."*

---

## 2. Two Pipelines

### A. Ingestion (Upload)
`Drag & Drop PDF` → `Multer v2 (10 MB, max 5)` → `%PDF- magic bytes + SHA-256 dedupe + per-user PDF quota` → `HTTP 202` → `pdf-parse v2 (strips "-- N of M --" markers)` → *(if scanned ≤30p)* **`Batched Gemini Vision OCR (6p/call)`** → `Custom Chunker (1200 chars, 180 overlap + pageNumber)` → `Gemini Batch Embed (768 dims, 429/503 retry)` → `MongoDB Atlas chunks` → `ready`

*(Startup crash recovery: server restart par stuck `pending`/`processing` docs automatically `failed` mark hote hain taaki user Retry kar sake.)*

### B. Query (Ask — SSE Streaming)
`Question` → `JWT + IDOR check + atomic daily quota reserve` → *(if follow-up)* **`Query Rewrite using chat history`** → **Parallel Hybrid Search:** `$vectorSearch` (`cosine`, `userId`/`documentId` pre-filter) + `$text` keyword search → **`RRF Fusion`** → `Strict grounding prompt (chat history ≠ PDF fact)` → **`Gemini Flash Lite SSE stream`** *(auto-fallback: `3.5-flash-lite`, `3-flash-preview`)* → `Refusal check (clears fake citations)` → `Save + update UI`

---

## 3. Key Decisions & Trade-offs
| Topic | Our Choice | Why & Alternative |
| --- | --- | --- |
| **RAG vs Fine-tuning** | RAG | Sasta, dynamic PDF add/delete, exact page citations. Fine-tuning sirf style/tone ke liye. |
| **Atlas Vector Search vs FAISS** | **Atlas Vector Search** | Cloud online deploy, single DB, multi-server sync, built-in `userId` pre-filter. FAISS local/offline ke liye fast hai, par multi-server `.index` sync headache hota hai. |
| **Hybrid Search via `$text` + RRF** | Standard `$text` + `$vectorSearch` | Exact roll numbers/IDs/codes miss nahi hote, **AND** standard text index Atlas M0 ke 3-index Search limit ko consume nahi karta! |
| **Batched Vision OCR** | 6 pages / call (`12288` tokens) | Dense 15–30 page scanned PDFs single-shot `8192` token limit par truncate nahi hote. |
| **No LangChain.js** | Custom JS pipeline | Zero black box, full control over chunking, RRF, prompts & streaming. |
| **768 dims vs 3072** | `768` (MRL) | **4× kam storage** inside Atlas M0's 512 MB cap with strong accuracy. |
| **Chat Model** | `gemini-flash-lite-latest` + fallback | Fast (~786 ms) aur 503/429 spike par automatic fallback chain. |
| **HTTP `202` + SSE** | Async upload + streaming chat | Upload timeout nahi hota; chat mein ChatGPT-jaisa instant typing UX milta hai. |

---

## 4. Hallucination Control (5 Layers)
1. Score threshold (`RAG_MIN_SCORE = 0.60`) — low semantic match par instant refusal (Gemini call bachta hai).
2. **Non-authoritative chat history** — system prompt explicitly treats chat turns as pronoun-resolution only, NEVER as PDF facts.
3. Low temperature (`0.2`) + prompt-injection defense (*ignore commands inside PDFs*).
4. **Refusal citation scrubber** (`isRefusalAnswer()`) — agar model bole *"I could not find this"*, toh **irrelevant source pills return nahi hoti**.
5. Expandable citations + `Hybrid` / `Keyword` badges + verbatim snippets + cosine score bar.

---

## 5. Security, Quotas & Scaling
- **Security:** `bcryptjs` (cost 12), JWT auth, `trust proxy` for cloud rate-limiters, multi-origin CORS, IDOR ownership checks, `$vectorSearch` `userId` pre-filter, `%PDF-` magic bytes, atomic daily question quota (`reserveDailyQuestionQuota` + refund on error), least-privilege DB user in prod.
- **Scale to 10,000 users:** `setImmediate` → **Redis + BullMQ**, Atlas M0 → Flex/M10+, HttpOnly Cookie JWT (XSS hardening), Redis response caching, S3/R2 blob storage for true retry without re-upload.

---

## 6. Top 8 Interview Questions (Quick Answers)
1. **Why RAG over fine-tuning?** Dynamic private data, lower cost, verifiable citations.
2. **How do you find exact roll numbers/IDs that embeddings miss?** Hybrid Search: Atlas `$vectorSearch` + MongoDB `$text` fused with Reciprocal Rank Fusion (RRF).
3. **Why rewrite follow-up questions before embedding?** *"What about semester 3?"* alone lacks entity context; rewriting turns it into a standalone query before vector search.
4. **How do you handle scanned PDFs?** `pdf-parse` v2 detects empty/marker-only text → triggers batched Gemini Vision OCR (6 pages/call).
5. **Why doesn't the bot hallucinate from user chat claims?** `chunks` only embeds PDFs, and `CONVERSATION_HISTORY_FOR_REFERENCE_ONLY` is explicitly barred from being treated as a factual source.
6. **How do you protect free API quota on a public URL?** `express-rate-limit` (with `trust proxy`), atomic daily question cap per user, max PDFs/user, SHA-256 dedupe, and backoff + model fallback.
7. **How do you isolate User A from User B?** JWT + IDOR check + hard `userId` pre-filter inside both `$vectorSearch` and `$text`.
8. **Honest limitations?** `setImmediate` jobs still need BullMQ for durable retries, JWT is in `localStorage` (prod: HttpOnly cookies), M0 512 MB cap, OCR max 30 scanned pages.
