This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel


---

## Discussion Monitor (instructor dashboard)

The instructor dashboard at `/discussion/monitor/[sessionId]` computes two live
analytics from the discussion transcript:

1. **Group Answers** — what the groups are collectively saying.
2. **Ethical Perspectives** — how that reasoning maps onto ethical frameworks
   (Utilitarian, Rights & Duties, Justice & Fairness, Virtue Ethics, Care Ethics).

Both are now produced with a **Chroma vector database** instead of the previous
string-similarity / topic-modelling pipeline.

### How the pipeline works

```
Supabase messages ──► embed (OpenAI text-embedding-3-small) ──► Chroma
                                                                  │
                       ┌──────────────────────────────────────────┘
                       ▼
   Group Answers                          Ethical Perspectives
   ─────────────                          ────────────────────
   canonicalise statements into short     k-NN query against a curated
   claims (cached LLM call), cluster      library of ethical-reasoning
   the claim vectors, then merge          anchors stored in Chroma;
   clusters whose representatives are     best match + margin decides
   the same answer (cached LLM call).     the framework.
                                                                  │
                                                                  ▼
                                        GET /api/analytics/[sessionId]
                                                                  │
                                                                  ▼
                                              Instructor dashboard (polled)
```

- `src/lib/analytics/chroma.ts` — client factory (local server **or** Chroma
  Cloud), collection management, batched reads/writes and anchor k-NN queries.
- `src/lib/analytics/indexer.ts` — incremental sync from Supabase to Chroma
  (content-hash diff, so polling never re-embeds unchanged messages).
- `src/lib/analytics/themes.ts` — vector clustering + cached LLM labels.
- `src/lib/analytics/ethics-anchors.ts` — the ethical anchor corpus.
- `src/lib/analytics/perspectives.ts` — Chroma k-NN classification and the
  group × framework aggregation.
- `src/lib/analytics/engine.ts` — orchestrates everything into one payload.
- `src/app/api/analytics/[sessionId]/route.ts` — the dashboard endpoint.
- `src/components/Instructor-Dashboard/*` — the redesigned dashboard.

Collections created automatically:

| Collection           | Contents                                                        |
| -------------------- | --------------------------------------------------------------- |
| `discussion_messages`| one record per message: text, 1536-d embedding, session/group/point metadata |
| `ethics_anchors`     | the curated framework anchors (global, seeded once per instance) |

### Local setup

```bash
npm install
npm run chroma:up      # docker compose up -d chroma  (Chroma on :8000)
npm run dev
```

Add to `.env` (see `.env.example`):

```bash
CHROMA_URL=http://localhost:8000
OPENAI_API_KEY=...
```

Without Docker you can run the Chroma CLI instead (it ships with the `chromadb`
npm package):

```bash
npm run chroma:serve   # chroma run --path ./.chroma
```

### Deploying to Vercel

Vercel functions have no persistent disk, so point the app at
[Chroma Cloud](https://www.trychroma.com/cloud) instead of a local server:

| Variable         | Value                          |
| ---------------- | ------------------------------ |
| `CHROMA_API_KEY` | your Chroma Cloud API key      |
| `CHROMA_TENANT`  | your tenant id                 |
| `CHROMA_DATABASE`| database name (e.g. `default`) |

`CHROMA_API_KEY` takes precedence over `CHROMA_URL`, so the same codebase works
locally (Docker) and in production (Cloud). Alternatively, point `CHROMA_URL` at
a self-hosted Chroma server (Railway, Fly.io, Render…) that is reachable over
HTTPS. The analytics route runs on the Node runtime with `maxDuration = 60` to
accommodate the first embedding pass.

### Tuning

| Variable                    | Default | Purpose                                            |
| --------------------------- | ------- | -------------------------------------------------- |
| `CHROMA_ANSWER_SIMILARITY`  | `0.7`   | cosine threshold for grouping canonical claims before consolidation |
| `CHROMA_ETHICS_MIN_SCORE`   | `0.3`   | minimum similarity to an anchor before counting a framework |
| `CHROMA_ETHICS_MIN_MARGIN`  | `0.012` | required gap between the best and 2nd-best framework |
| `ANALYTICS_LABEL_MODEL`     | `gpt-4o-mini` | normalises claims and consolidates near-duplicate answer clusters (both cached) |

If the dashboard shows a **“Vector store not reachable”** banner, the analytics
API could not reach Chroma — start the container (`npm run chroma:up`) or check
the Chroma Cloud credentials. The dashboard always reports the last successful
analysis instead of blanking out.

