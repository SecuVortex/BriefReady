# BriefReady

Paste a client request, email, or WhatsApp export. **BriefReady** sorts every point into **Confirmed**, **Unclear**, **Excluded**, or **Missing**, ties each item to the client's exact words and character offsets, drafts clarifying questions (English or Hinglish), and generates deliverables inside **BriefReady Studio**.

- **Showcase (`/`):** Product overview, live 42-request benchmark proof runner, and verbatim quote tamper check.
- **BriefReady Studio (`/studio`):** 3-pane OpenUI workspace with persistent thread history, model selector, `.txt` chat upload, streaming OpenUI evidence tables, and right-hand Progress & Export Files (`project-brief.md`, `delivery-roadmap.md`, `clarifying-questions.txt`, `client-report.html`).
- **Evidence-first rule engine:** Runs deterministically in ~17 ms (`engine.js`) with a quote verifier that blocks paraphrases, invented figures, and freelancer lines.
- **AI streaming with safe fallback:** Supports **OpenUI Gateway** (`THESYS_API_KEY`) and **OpenRouter** (`OPENROUTER_API_KEY`), automatically falling back to valid deterministic OpenUI Lang components if no key is configured or provider credits run out.

---

## Architecture & Project Structure

```text
src/
  app/
    page.tsx                     # Showcase landing route (/)
    landing.css                  # Showcase styling
    studio/
      page.tsx                   # Studio route (/studio)
      studio.css                 # 3-pane workspace styling
    api/
      chat/route.ts              # OpenUI streaming chat + engine tools + fallback
      frontend-token/route.ts    # OpenUI Gateway token minting & backend status
      analyze/route.ts           # REST JSON analyzer endpoint
      health/route.ts            # Readiness check (version, backend, uptime)
    healthz/route.ts             # Lightweight liveness endpoint
  components/
    hero-showcase.tsx            # Interactive screenshot switcher, 42-case proof & tamper test
    brief-studio.tsx             # BriefReady Studio 3-pane workspace shell
    brief-artifacts.tsx          # Inline & full-pane artifact preview renderers
  lib/
    engine-bridge.ts             # Deterministic analyzer + Markdown/HTML/JSON export builders
    library.ts                   # OpenUI component schema + Zod validation
    tools.ts                     # AI SDK tool definitions (analyze_client_request, create_project_artifact)
    models.tsx                   # Model selector catalog (OpenUI Gateway & OpenRouter)
    starters.tsx                 # Starter client request scenarios
    local-storage.ts             # Client-side thread & artifact persistence
engine.js                        # Core deterministic extraction, context pass & verifier engine
evalset.js                       # 42 labelled requests & benchmark metrics
test/run.js                      # Automated invariant, performance & server test suite
```

## Measured Proof (42-Request Suite)

| Metric | Target | Set A (20) | Set B blind | Set B now | Set C (12) |
|---|---|---|---|---|---|
| Quotes verbatim at their position | 100% | 100% | 100% | 100% | 100% |
| Invented facts in briefs | 0 | 0 | 0 | 0 | 0 |
| Vague-term recall | >= 85% | 100% | **55.6%** | 94.4% | 100% |
| Confirmed precision | >= 90% | 100% | 96.9% | 97.4% | 100% |

---

## Run Locally

Requires **Node.js 18+** (Node 20 recommended).

```bash
cp .env.example .env      # optional: configure THESYS_API_KEY or OPENROUTER_API_KEY
npm install
npm run generate          # regenerate src/generated/spec.json from src/lib/library.ts
npm run build
npm start                 # serves http://localhost:3000
```

Useful development and verification scripts:

```bash
npm run dev               # Next.js dev server on http://localhost:3000
npm run typecheck         # TypeScript compiler check
npm run lint              # ESLint check
npm test                  # 16 deterministic invariants + API & performance tests
npm run eval              # Print full 42-case benchmark scorecard
```

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `THESYS_API_KEY` | Optional | OpenUI Gateway backend for `/studio` (`npx @openuidev/cli@latest generate-api-key`) |
| `OPENROUTER_API_KEY` | Optional | OpenRouter LLM streaming for `/api/chat` |
| `APP_ID` | Optional | App identifier passed to OpenUI Cloud (default `briefready`) |
| `DEMO_USER_ID` | Optional | Workspace identifier prior to authentication (default `demo-user`) |
| `PORT` | Optional | HTTP port (default `3000`) |

When neither `THESYS_API_KEY` nor `OPENROUTER_API_KEY` is configured (or when trial credits are exhausted), `/api/chat` serves deterministic OpenUI Lang output computed by `engine.js`.

## Endpoints

| Route | Purpose |
|---|---|
| `GET /` | Marketing showcase & interactive 42-case verification proof |
| `GET /studio` | BriefReady Studio 3-pane OpenUI workspace |
| `POST /api/chat` | Streaming AI / deterministic OpenUI Lang response + tool calls |
| `GET, POST /api/frontend-token` | Active backend mode & short-lived OpenUI Cloud token |
| `GET, POST /api/analyze` | Direct deterministic/AI extraction endpoint |
| `GET /api/health` | Readiness check (`status`, `version`, `backend`, `uptime`, `node`) |
| `GET /healthz` | Liveness check (`{"status":"ok"}`) |

## Deploy

### Vercel (Recommended)

```bash
npx vercel --prod
```

Configure `THESYS_API_KEY` or `OPENROUTER_API_KEY` in **Project Settings -> Environment Variables**.

### Render Blueprint

1. Push the repository to GitHub.
2. In Render, choose **New + -> Blueprint** and select this repo (`render.yaml` configures `npm ci --include=dev && npm run build`, `npm start`, and `/api/health`).
3. Add `THESYS_API_KEY` or `OPENROUTER_API_KEY` in **Environment** if using cloud LLM streaming.

### Docker (Railway, Fly.io, Cloud Run)

```bash
docker build -t briefready .
docker run -p 3000:3000 --env-file .env briefready
```

## AI review: OpenRouter orchestration (legacy server, `npm run legacy`)

> Runs in the zero-dependency server (`server.js` → `POST /api/orchestrate`). Not yet wired into the Next.js app; see AGENTS.md.

"Deep check with AI" runs a multi-stage pipeline on the server. The model only proposes; deterministic code decides.

```
rules engine ─▶ EXTRACT ─▶ checker ─▶ REPAIR (≤2) ─▶ merge with rules (conservative label wins)
             ─▶ CRITIC (evidence-backed patches) ─▶ checker ─▶ cross-checks (e.g. "5-page" vs 6 names)
             ─▶ QUESTIONS ─▶ anti-slop linter ─▶ REPAIR (≤1) ─▶ template fallback
```

- **Skills (`skills/*.md`).** Versioned instructions per stage: core evidence, negation scope, dates, budget, attribution and responsibility, ambiguity, deliverables, questions, anti-slop, repair, critic. Every run records `name@version` in its audit log.
- **Checker (`lib/validate.js`).** It verifies:
  - every quote is verbatim and from the client's own lines (freelancer lines are rejected);
  - labels and slots are valid;
  - exclusions are not wider than what the client said ("no customer accounts" never removes "Admin login");
  - weekday and date agree;
  - no value contains numbers the client never wrote;
  - feedback times are not deadlines;
  - targets and caps are not merged.

  Violations go back to the model as a repair prompt.
- **Question linter.** No greeting or filler phrases, no hype words, no emoji or exclamation marks, word limits, one question mark, no invented numbers, and the client's own words quoted. Each question has WhatsApp, Email and Hinglish versions.
- **Reliability.** Retries on 429/5xx/bad JSON, OpenRouter model fallbacks (`models`), `require_parameters` for JSON mode, per-call timeouts. If the critic fails, the run continues. If questions fail, the deterministic templates are used. An in-memory cache keyed by text, model and skill versions avoids repeat calls.
- **Audit trail.** Shown in the app and returned by `/api/orchestrate`: stages, timings, calls, tokens, cost, skills, and every blocked item with the reason.

Setup: set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`, `OPENROUTER_FALLBACK_MODELS`) on Render or Vercel. To use a free local model instead, set `ORCH_BASE_URL=http://localhost:11434/v1` and pick an Ollama model. Without either, the app runs on rules only.

Measure it on the 12 weak-area prompts (rules baseline vs AI pipeline):
```
OPENROUTER_API_KEY=sk-or-... npm run eval:ai
```
Rules alone currently pass 33 of the 45 checks. The AI score depends on the model you choose; run the command and report what it prints.

For AI coding agents maintaining this repo, see **AGENTS.md**.
