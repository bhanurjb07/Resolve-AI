# Resolve AI Support Agent

An AI support agent for **SpotifyCares**, built on the real
[Customer Support on Twitter](https://www.kaggle.com/datasets/thoughtvector/customer-support-on-twitter) dataset (2.8M tweets).

For every incoming customer tweet it:

1. **classifies** it into one of 9 intents defined from the data,
2. **drafts a reply** grounded in how SpotifyCares resolved the most similar past conversations (retrieved with pgvector),
3. **decides** whether to **AUTO-HANDLE** it or **ESCALATE** it to a human, and **states the reason**.

| Deliverable | Where |
| --- | --- |
| 1. Runnable pipeline, headline results in < 15 min | [Reproduce the headline results](#reproduce-the-headline-results-under-15-minutes) |
| 2. Golden evaluation set (215 hand-labelled tweets) + sampling note | [`backend/eval/goldLabels.json`](backend/eval/goldLabels.json), [how it was built](REPORT.md#2-golden-evaluation-set) |
| 3. Evaluation harness: metrics, LLM-as-judge, judge vs human | [`backend/eval/`](backend/eval), [Human review tab](#run-the-app) |
| 4. Report | **[REPORT.md](REPORT.md)** |
| 5. Decision log | **[DECISIONS.md](DECISIONS.md)** |

**Stack:** Node.js + Express (ES modules) | PostgreSQL + pgvector (`pg`) | Gemini (classification, embeddings, drafting, judge) | React + Vite + Tailwind | Vitest + Supertest | Docker Compose.

---

## Reproduce the headline results (under 15 minutes)

Everything the numbers depend on is committed: the embedded knowledge base (`data/kb/support_cases.jsonl.gz`), the raw output for every gold tweet (`backend/eval/results/cases.jsonl`). **No API key is needed for this path.**

Prerequisites: Node.js 20+ and Docker Desktop.

```bash
docker compose up -d                 # PostgreSQL 17 + pgvector on port 5433 (~1 min)
cd backend
npm install                          # ~1 min
npm run report                       # recompute every metric from the saved results (~1 s)
npm test                             # 36 unit/API tests (~2 s)
```

`npm run report` prints the headline table and rewrites `eval/results/report.md` and `eval/results/latest.json`.

To see the agent live and **re-run the evaluation yourself** (needs a Gemini key, see [Gemini free tier](#gemini-free-tier)):

```bash
cp .env.example .env                 # put your GEMINI_API_KEY in it
npm run db:init                      # tables + pgvector index
npm run kb:import                    # restore the 1,600 embedded cases, no API calls (~20 s)
npm run build-cases                  # needs data/twcs/twcs.csv; builds the gold tweets' text (~30 s)
npm run eval -- --fresh --limit 25   # re-run agent + baselines + judge on 25 gold tweets (~10 min on free tier)
```

---

## How it works

1. Customer tweet comes in.
2. In parallel: intent classification (intent, confidence, language, risk flags) and a Gemini embedding (gemini-embedding-001, 768-d).
3. PostgreSQL + pgvector returns the top-5 similar historical SpotifyCares cases.
4. Evidence validation: how many cases are >= 0.86 similar, and did the brand resolve them publicly or move to DM?
5. Gemini drafts a reply from the supporting past replies only.
6. Decision rules (plain JS, 7 named checks) give AUTO_HANDLE (reply + reason) or ESCALATE (draft for the human + reason).

| Step | File | What it does |
| --- | --- | --- |
| Classify | [classifier.js](backend/src/services/classifier.js) | Gemini with a JSON schema -> `intent`, `confidence`, `sentiment`, `language`, `riskFlags`. A regex double-checks personal data. |
| Embed + retrieve | [gemini.js](backend/src/services/gemini.js), [retriever.js](backend/src/services/retriever.js) | Cosine search over an HNSW index in pgvector. |
| Validate evidence | [evidence.js](backend/src/services/evidence.js) | Supporting cases above the threshold, intent agreement, and **DM rate**: how often SpotifyCares had to ask for account details in similar cases. |
| Draft | [drafter.js](backend/src/services/drafter.js) | A <= 280-char reply in the brand voice from the supporting cases only, plus "is this answerable from the evidence?". |
| Decide | [decision.js](backend/src/services/decision.js) | 7 named checks. Auto-handle only if all pass, and the reason lists every failed check. |
| Orchestrate | [agent.js](backend/src/services/agent.js) | Runs the pipeline and logs every decision to `agent_runs`. |

### Decision rules

| Check | Passes when |
| --- | --- |
| `intent_confidence` | classifier confidence >= 0.6 |
| `safe_intent` | intent is not `billing_payment` / `account_access` (money and security always need a human) |
| `english` | language is `en` |
| `no_risk_flags` | no hacked account, payment dispute, legal threat, abuse, personal data, or chasing an existing ticket |
| `enough_evidence` | >= 2 past cases with similarity >= 0.86 |
| `resolved_publicly` | < 50% of those cases were moved to DM |
| `grounded_draft` | the drafter says the reply is answerable from the evidence, with confidence >= 0.6 |

### Intents (defined from the data)

| Intent | Real example | Policy |
| --- | --- | --- |
| `billing_payment` | "I got charged twice and I wanna cancel and get my money back" | always escalate |
| `subscription_plan` | "I paid for premium on the 19th... on my desktop it says free" | evidence decides |
| `account_access` | "Someone has changed my email and hacked my Spotify" | always escalate |
| `playback_technical` | "My music keeps pausing whenever I open Twitter" | evidence decides |
| `library_downloads` | "all my downloads disappear" | evidence decides |
| `content_catalog` | "why isn't reputation on spotify yet" | evidence decides |
| `how_to_question` | "is there a way I can see which device is playing from my account?" | evidence decides |
| `feature_feedback` | "There should be a way to search songs on your playlist" | evidence decides |
| `other` | "u guys are the best", "hello check dm please !!" | evidence decides |

---

## Full pipeline from the raw dataset

```bash
cd backend
npm run analyze-brands     # compare brands over all 2.8M tweets (~35 s)
npm run build-cases        # 25,543 SpotifyCares conversations, 5% held-out test split (~30 s)
npm run db:init
npm run index-cases        # label + embed 1,600 train cases (INDEX_LIMIT) into pgvector
npm run calibrate          # pick the similarity threshold from TRAIN data only
npm run kb:export          # save the embedded knowledge base to data/kb/
npm run eval               # agent + 3 reply baselines + judge on the 215 gold tweets (resumable)
npm run report             # metrics + report from the saved results
```

`npm run discover-intents` asks Gemini to propose a taxonomy from a random sample of tweets, to cross-check `src/intents.js`. `npm run build-cases -- --sample` runs the pipeline on `data/sample.csv`.

## Run the app

```bash
cd backend && npm run dev                    # API on http://localhost:4000
cd frontend && npm install && npm run dev    # UI on http://localhost:5173
```

- **Agent playground**: paste a tweet or click a real held-out one, and see the intent, draft, decision, reason, every check and the retrieved evidence.
- **Evaluation**: all metrics, the baseline comparison, the threshold sweep, and every evaluated case with filters for mistakes.
- **Human review**: blind rating of 40 drafts, used to measure how well the LLM judge agrees with a person. **Save** recomputes the agreement.
- **Dataset & intents**: brand comparison, dataset stats, the taxonomy and knowledge-base distribution.

## Gemini free tier

Daily quotas are small and counted **per model and per project**:
- `gemini-embedding-001`: 1,000 texts/day. Every text in a batch counts, and every agent run needs one.
- `gemini-3.6-flash`: 20 requests/day. `gemini-2.5-*` is closed to new users.

So `.env.example` uses `gemini-3.1-flash-lite` for chat and `gemini-3.5-flash-lite` for the judge. `index-cases` and `eval` resume where they stopped, and a daily-quota error stops them with a clear message instead of retrying.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/agent/run` | `{ "message": "..." }` -> classification, similar cases, evidence, draft, decision, latency |
| `GET` | `/api/agent/runs` | Last 20 decisions (the escalation queue) |
| `GET` | `/api/samples` | Real held-out tweets to try |
| `GET` | `/api/stats` | Dataset stats, brand analysis, intents, knowledge-base distribution |
| `GET` | `/api/eval/latest` | Latest evaluation report |
| `GET` / `POST` | `/api/eval/review` | Blind human-review items / save ratings and recompute judge agreement |
| `GET` | `/api/health` | DB status, indexed case count, Gemini key present |

## Project structure

```
Resolve-AI/
|-- REPORT.md, DECISIONS.md       report + decision log
|-- docker-compose.yml            PostgreSQL + pgvector
|-- data/
|   |-- twcs/twcs.csv             raw dataset (not committed)
|   |-- sample.csv
|   |-- kb/support_cases.jsonl.gz embedded knowledge base (committed, 4 MB)
|   `-- processed/                generated cases + stats
|-- backend/
|   |-- src/                      config, intents, Express app, routes, services, db, utils
|   |-- scripts/                  analyzeBrands, buildCases, discoverIntents, initDB, indexCases, calibrateThreshold, exportKb, importKb
|   |-- eval/                     goldLabels.json, runEval, judge, baselines, metrics, buildReport, report, results/
|   `-- tests/                    Vitest + Supertest
`-- frontend/src/components/      Playground, ResultView, EvaluationReport, HumanReview, DatasetOverview
```
