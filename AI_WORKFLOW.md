# AI Workflow — Semantic Doctor Search & Recommendations

Status: Approved — implementation in progress
Scope: Public doctor search and recommendations
Provider: Google Gemini free-tier embeddings
Data policy: No patient data

---

## 1. Summary

This project will use AI for **semantic doctor search**, not for diagnosis or
medical chat. Public doctor profiles are embedded into vectors. A patient's
natural-language search phrase is embedded and compared with those vectors.
Results are ranked using semantic similarity plus existing filters, keyword
relevance, rating, and experience.

AI is optional: if the provider is disabled, unavailable, or over quota, the
application falls back to the existing keyword search.

No patient records, patient identifiers, appointment history, prescriptions, or
medical documents are sent to the AI provider.

---

## 2. Goals

- Let patients search using natural language, for example:
  "heart specialist in Bengaluru under ₹1000 who speaks Kannada".
- Rank verified, active doctors by relevance.
- Show "Similar doctors" on doctor detail pages.
- Provide filter-based top-rated recommendations without storing patient
  preferences or medical history.
- Keep the existing doctor search and filters working.
- Keep AI provider keys server-side only.
- Stay within the Gemini free-tier quota and degrade gracefully.
- Preserve privacy: public doctor data only, transient search queries.

## 3. Non-goals

- No AI diagnosis or treatment advice.
- No AI chatbot in the patient/doctor consultation flow.
- No AI-generated prescriptions or clinical notes.
- No patient data in embeddings or prompts.
- No admin natural-language analytics in the first release.
- No vector database migration in the MVP; see the scale-up path.

---

## 4. Decisions

| Decision | Choice |
|---|---|
| AI capability | Embeddings-based semantic search |
| Embedding provider | Gemini free tier |
| First recommendations | Similar doctors + filter-based top-rated |
| Patient data | None |
| Vector storage MVP | `Float[]` in Postgres + app-side cosine |
| Search fallback | Existing keyword search |
| Frontend | RTK Query, no streaming |
| API key exposure | Backend only; never `VITE_*` |
| CI | Mocked provider; no external AI calls |

---

## 5. Architecture

```mermaid
flowchart LR
  A[Doctor profile<br/>public fields only] --> B[Indexer]
  B --> C[Gemini Embeddings]
  C --> D[(doctor_embeddings)]
  Q[Patient search query] --> E[Query embedding]
  E --> F[Cosine + hybrid ranking]
  D --> F
  F --> G[Ranked doctors]
  F -. provider failure / quota .-> H[Existing keyword search]
  D --> I[Similar doctors]
  J[Specialty / city / fee filters] --> F
```

### Components

- **Indexer** — builds safe public text from a doctor profile and creates an
  embedding.
- **Gemini client** — server-side embedding API client with timeout, retry,
  caching, and quota guard.
- **Semantic index** — in-memory cache of active verified doctor embeddings.
- **Semantic search service** — applies filters, computes cosine similarity,
  blends ranking signals, and falls back to keyword search.
- **Public API** — semantic search and similar-doctor endpoints.
- **Frontend** — smart search input, result badge, fallback notice, and
  similar-doctor cards.

---

## 6. Workflows

### 6.1 Doctor indexing

Triggered by:

1. Admin approves or verifies a doctor.
2. Doctor updates their public profile.
3. Manual backfill (`npm run ai:index`).
4. Optional admin reindex endpoint.

Steps:

1. Load the doctor with specializations and clinics.
2. Build public text:
   - full name
   - qualification
   - bio
   - experience
   - specialization names
   - clinic names and cities
   - languages
   - consultation types
3. Explicitly exclude:
   - user ID, email, phone, registration number
   - appointments, prescriptions, medical records
   - reviews, complaints, payments
   - any patient data
4. Compute a content hash.
5. If the hash is unchanged, skip.
6. Call Gemini with `RETRIEVAL_DOCUMENT`.
7. Upsert `doctor_embeddings` with model, dimensions, hash, and vector.
8. Invalidate the in-memory semantic index.
9. On failure, log the error and keep the previous embedding. Doctor updates
   must still succeed.

### 6.2 Semantic search

`GET /api/v1/doctors/search/semantic`

Steps:

1. Validate `q` (3–200 characters) and existing filters.
2. Normalize the query.
3. Check the query-embedding cache using a SHA-256 hash.
4. If missing, call Gemini with `RETRIEVAL_QUERY`.
5. Apply hard database filters:
   - active, verified, not deleted
   - specialization
   - location/city
   - language
   - consultation type
   - clinic
   - fee, experience, rating
6. Load candidate embeddings from the in-memory index.
7. Compute cosine similarity.
8. Compute lexical relevance from query-token overlap.
9. Blend semantic, lexical, rating, and experience signals.
10. Apply availability filtering when requested.
11. Paginate.
12. Return results with metadata.

### 6.3 Similar doctors

`GET /api/v1/doctors/:id/similar`

1. Load the source doctor's stored embedding.
2. Compare it with other active, verified doctor embeddings.
3. Exclude the source doctor.
4. Rank by cosine similarity, optionally blended with rating/experience.
5. Return up to `limit` doctors.
6. No Gemini call is needed at request time.

### 6.4 Filtered top-rated recommendations

- Use the existing doctor search API with `sort=rating_desc` and explicit
  filters.
- No AI call.
- No stored patient preferences.
- Suitable for a "Recommended specialists" strip on Home or the patient
  dashboard.

### 6.5 Fallback flow

The keyword search is used when:

- AI is disabled.
- The API key is missing.
- The daily quota is exhausted.
- Gemini returns 429, 5xx, or times out.
- The query embedding cannot be generated.
- No doctor embeddings are available.

Response remains HTTP 200 with:

```json
{
  "meta": {
    "semantic": false,
    "fallback": true
  }
}
```

The frontend shows a subtle "Showing keyword results" notice.

---

## 7. Data model

```prisma
model DoctorEmbedding {
  doctorId    String   @id @map("doctor_id") @db.Uuid
  model       String
  dimensions  Int
  contentHash String   @map("content_hash")
  embedding   Float[]  // Postgres double precision[]
  updatedAt   DateTime @updatedAt @map("updated_at")

  doctor Doctor @relation(fields: [doctorId], references: [id], onDelete: Cascade)

  @@map("doctor_embeddings")
}
```

Add to `Doctor`:

```prisma
embedding DoctorEmbedding?
```

### Why `Float[]` for the MVP

- CI uses `postgres:15`, which does not include the `vector` extension.
- The current doctor directory is small enough for app-side cosine similarity.
- No database extension or CI image change is required.

### Scale-up path

When the directory grows beyond roughly 2,000–5,000 doctors:

- switch to `vector(768)` and an HNSW index;
- use `pgvector/pgvector:pg15` in CI;
- query nearest neighbours with `<=>`;
- keep the same API and fallback behavior.

---

## 8. API contracts

### 8.1 Semantic search

```http
GET /api/v1/doctors/search/semantic
  ?q=heart%20specialist%20in%20bengaluru%20under%201000
  &specialization=cardiology
  &location=bengaluru
  &language=Kannada
  &maxFee=100000
  &consultationType=IN_PERSON
  &page=1
  &limit=12
```

Response:

```json
{
  "success": true,
  "message": "Doctors",
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 12,
    "total": 0,
    "totalPages": 0
  },
  "meta": {
    "semantic": true,
    "fallback": false,
    "model": "gemini-embedding-001",
    "tookMs": 142
  }
}
```

### 8.2 Similar doctors

```http
GET /api/v1/doctors/:id/similar?limit=4
```

Response uses the existing doctor list envelope.

### 8.3 Optional admin reindex

```http
POST /api/v1/admin/ai/reindex
```

- SUPER_ADMIN or settings-write permission.
- Triggers a full or incremental reindex.
- Returns counts of indexed/skipped/failed doctors.

---

## 9. Ranking

Hard filters are applied before scoring.

```text
semantic = (cosineSimilarity + 1) / 2
lexical  = query-token overlap score in [0, 1]
rating   = ratingAvg / 5
experience = min(experienceYears / 20, 1)

score =
  0.65 * semantic +
  0.20 * lexical +
  0.10 * rating +
  0.05 * experience
```

Weights are constants for the MVP and can move to configuration later.

`availableOnly` fetches a larger candidate set, runs the existing availability
checks, then paginates.

---

## 10. Configuration

Add to `backend/src/config/env.ts` and `backend/.env.example`:

| Variable | Default | Notes |
|---|---|---|
| `AI_ENABLED` | `false` | Feature flag |
| `AI_PROVIDER` | `none` | `none` or `gemini` |
| `GEMINI_API_KEY` | empty | Secret; Render env only |
| `AI_EMBEDDING_MODEL` | `gemini-embedding-001` | Env-configurable |
| `AI_EMBEDDING_DIMENSIONS` | `768` | Must match stored vectors |
| `AI_TIMEOUT_MS` | `15000` | Per request |
| `AI_MAX_QUERY_CHARS` | `200` | Query cap |
| `AI_QUERY_CACHE_TTL_SECONDS` | `3600` | Query embedding cache |
| `AI_DAILY_EMBEDDING_LIMIT` | `900` | Stay under free RPD |
| `AI_SEARCH_RATE_LIMIT_PER_MINUTE` | `30` | Per IP |
| `AI_INDEX_CACHE_TTL_SECONDS` | `600` | In-memory index TTL |

Rules:

- If `AI_ENABLED=true` and the key is missing, log a warning and use keyword
  search.
- Never expose these values through `VITE_*`.
- Never commit the API key.
- Store model and dimensions with each embedding; reindex when they change.

---

## 11. Privacy and safety

### Data sent to Gemini

Only:

- public doctor profile text;
- the transient search query.

Never:

- patient names, emails, phone numbers, or IDs;
- appointment or prescription data;
- medical records or uploaded documents;
- payment or complaint data;
- doctor private account data.

### Query handling

- Do not persist raw search queries.
- Do not log raw search queries.
- Cache query embeddings by SHA-256 hash.
- Rate-limit by IP; do not build patient profiles.
- Recommendations use explicit filters/session only.

### Provider terms

Gemini's free tier may use submitted data for product improvement. Only public
doctor data and a transient query are sent. If query text must remain private,
switch to the local provider while keeping the same architecture.

### Medical safety

- AI ranks doctors; it does not diagnose or recommend treatment.
- No AI-generated medical advice is shown.
- The UI includes: "AI ranks public doctor profiles. This is not medical
  advice."

---

## 12. Caching, quotas, and failure handling

- Query embedding cache: `ai:query:<sha256>` for one hour.
- Optional result cache: 60 seconds, keyed by normalized filters and query hash.
- Daily embedding counter: `ai:embeddings:YYYY-MM-DD`, guarded in Redis when
  available.
- Per-IP rate limit: 30 requests/minute in production.
- Retry Gemini once on 429/5xx with jitter.
- Time out after `AI_TIMEOUT_MS`.
- Fallback to keyword search on any AI failure.
- Indexing failure must not fail doctor profile updates.
- Add metrics/logs for latency, provider errors, cache hits, and fallback rate.

---

## 13. Backfill and reindexing

Add `npm run ai:index`:

- Loads verified, active doctors.
- Skips unchanged content hashes.
- Batches requests to reduce quota usage.
- Prints indexed/skipped/failed counts.
- Supports `--all` to force reindex.

Operational run:

```powershell
cd backend
$env:DATABASE_URL="<production-database-url>"
$env:AI_ENABLED="true"
$env:AI_PROVIDER="gemini"
$env:GEMINI_API_KEY="<key>"
npm run ai:index
```

Optional admin endpoint triggers the same service for environments without a
shell.

---

## 14. Testing

### Backend

- Gemini response parsing and dimension validation.
- Timeout, 429, 5xx retry, and final failure.
- Query cache uses a hash; raw query is not logged.
- Doctor text builder excludes all patient and private fields.
- Cosine similarity and hybrid ranking.
- Semantic search filters, pagination, and fallback.
- Similar doctors exclude self and unverified/inactive doctors.
- Validation errors and rate limiting.
- Integration tests use `AI_ENABLED=false` or a mocked provider; no network.

### Frontend

- Smart search sends `q` and filters.
- Semantic results render.
- Fallback notice renders.
- Similar doctors render.
- Empty and error states.
- MSW mocks; no live API calls.

### Verification

```powershell
cd backend
npm run typecheck
npm test

cd ..\frontend
npm run lint
npm test
$env:VITE_API_URL="/api/v1"
npm run build
```

---

## 15. Deployment

1. Add `GEMINI_API_KEY` to Render as a secret.
2. Set `AI_ENABLED=true`, `AI_PROVIDER=gemini`, model, dimensions, and limits.
3. Run `prisma migrate deploy`.
4. Run `npm run ai:index` against the production database.
5. Deploy the backend and frontend.
6. Verify:
   - semantic search returns `meta.semantic=true`;
   - similar doctors loads;
   - keyword fallback works when AI is disabled;
   - no API key appears in the frontend bundle.
7. Monitor the Gemini free-tier quota and fallback rate.

Render free-tier notes:

- The API may sleep; the first AI request can be slower.
- Redis may be external; cache failures must not break search.
- The AI key is a Runtime secret, not a build variable.

---

## 16. Rollout phases

| Phase | Deliverable |
|---|---|
| 0 | This workflow document and configuration review |
| 1 | Prisma model, env config, Gemini client, indexing service |
| 2 | Semantic search endpoint + hybrid ranking + fallback |
| 3 | Smart search UI + similar-doctors UI |
| 4 | Filtered top-rated recommendation strip |
| 5 | Backfill, tests, deployment verification |
| 6 | Optional pgvector upgrade when scale requires it |

Commit and push only after the implementation, tests, and live verification
complete.

---

## 17. Future extensions (out of scope)

- Doctor documentation assistant.
- Admin natural-language analytics.
- Patient support chatbot.
- AI-generated visit summaries.
- Personalized recommendations based on stored preferences.
- pgvector/HNSW indexing at scale.

Any future medical-data AI feature requires a separate privacy and safety review.

---

## 18. Open decisions

- Confirm Gemini free-tier use is acceptable for transient search queries.
- Confirm the initial embedding model and dimensions in AI Studio.
- Confirm whether doctor profile updates should reindex synchronously or lazily.
- Confirm the admin reindex endpoint is required.
