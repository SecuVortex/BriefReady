# BriefReady

Paste a client request, email or whole WhatsApp chat. BriefReady sorts every point into **Confirmed**, **Unclear** or **Missing**, ties each one to the client's exact words, drafts clarifying questions (English or Hinglish), and writes a project brief that contains **nothing the client didn't say**.

- **Rule engine first.** Runs in the browser in milliseconds, offline, explainable.
- **AI is an optional fallback.** It is used only when the rules are unsure, and every AI answer must pass the same quote verifier.
- **No paid dependencies.** No npm packages at all. AI can be a free local model (Ollama) or a free tier (Gemini, Groq).

---

## What it detects

| Situation | Example | Result |
|---|---|---|
| Explicit requirement | "5 page website", "₹25,000", "by 20 January" | **Confirmed**, with the quote |
| Negation | "No login needed", "payment nahi chahiye", "लॉगिन नहीं चाहिए" | **Not needed**. Shown under *Out of scope*, never Confirmed |
| Future / optional | "maybe later a mobile app", "payments in phase 2" | **Unclear (later)**. Shown under *Later / optional* |
| Approximate / capped budget | "around 30k", "under 5k", "25k max", "15 hazaar" | **Confirmed (approximate)**, plus a question about the cap |
| Exact / relative / approximate dates | "20 Jan", "next Friday", "kal tak", "mid-January", "before Diwali" | Confirmed, or Unclear with the possible dates resolved from the message date |
| Either-or choices and client questions | "website or maybe an app", "Android or iOS?" | **Unclear (choice)**, asked as one question |
| Delegation | "colours up to you", "aap dekh lo" | **Unclear (delegated)**: "shall I send 2–3 options?" |
| Vague wording | "modern", "ASAP", "accha sa", "जल्दी", "like Zomato" | **Unclear**, with a specific question |
| Typos | "moderen", "urjent" | **Unclear**, noted as a possible misspelling |
| Corrections | "Budget 20k. Actually 25k max" / a later message | Old value struck through, new value wins |
| Conflicts | "by 10 Jan … deadline 15 Jan" (same message) | **Unclear (conflict)**: "which one is correct?" |
| Chats | Android/iOS WhatsApp exports, "Client:/Me:", "Rahul:/Aman:" | Only the **client's** lines count as evidence |
| Nothing said | No budget, no revisions, no owner… | **Missing**, from a fixed 12-slot checklist adapted to the job type |

Languages: English, Hinglish (Roman script) and Hindi (Devanagari).

## How it stays honest

1. **Evidence-first.** Every item stores the exact quote and its character offsets.
2. **Quote verifier.** Each item is re-checked against the original text and against the client-only view of a chat. Paraphrases, guesses and the freelancer's own words are blocked. AI suggestions go through the same check (see the in-app *Tamper test*).
3. **Brief from Confirmed only.** Excluded and later/optional items get their own clearly labelled sections.
4. **Measured, not claimed.** `npm run eval` and the in-app *Proof* section score the engine on 42 hand-labelled requests.

| Metric | Target | Set A (20, used to build rules) | Set B blind run | Set B now | Set C (12, v4 regression) |
|---|---|---|---|---|---|
| Quotes verbatim at their position | 100% | 100% | 100% | 100% | 100% |
| Invented facts in briefs | 0 | 0 | 0 | 0 | 0 |
| Vague-term recall | ≥85% | 100% | **55.6%** | 94.4% | 100% |
| Confirmed precision | ≥90% | 100% | 96.9% | 97.4% | 100% |
| "Not needed" items wrongly confirmed | 0 | – | – | 0 | 0 (6/6 detected) |

How to read these numbers:
- **Set B** was written after the rules were frozen and scored blind once. That blind score is kept on purpose. The set was then used to fix gaps, so "Set B now" is no longer blind.
- **Set C** was written alongside the v4 rules. It is a regression suite, not a blind test.
- All three are small, team-written sets. Treat them as indicative, not statistically representative.

---

## Project structure

```
index.html  style.css  app.js     Frontend (UI, unchanged structure)
engine.js                          Rule engine: extraction, context pass, verifier, questions, brief
evalset.js                         42 labelled requests + metrics (Node and browser)
lib/ai.js                          Optional AI fallback (shared by both hosts)
server.js                          Production server for Render/Docker (zero dependencies)
api/analyze.js                     Same AI endpoint as a Vercel serverless function
test/run.js                        Test suite (node:test, no dependencies)
render.yaml  Dockerfile  Procfile  vercel.json  .env.example
```

## Run locally

Requires **Node.js 18 or newer**. Nothing to install.

```bash
cp .env.example .env      # optional, only needed for the AI fallback
npm start                 # http://localhost:3000
npm run dev               # auto-restart on file changes
npm test                  # 16 tests: engine on real conversations, invariants, server, Vercel wrapper
npm run eval              # evaluation report
```

Opening `index.html` directly also works, but in rules-only mode.

### Optional AI fallback (all free)

| Option | Setup |
|---|---|
| **Local model (most private)** | Install [Ollama](https://ollama.com), run `ollama pull qwen2.5:3b`, then in `.env` set `OPENAI_BASE_URL=http://localhost:11434/v1` and `AI_MODEL=qwen2.5:3b` |
| **Google Gemini** | Free key at <https://aistudio.google.com/apikey>, then `GEMINI_API_KEY=...` |
| **Groq** | Free key at <https://console.groq.com/keys>, then `GROQ_API_KEY=...` |

Set only one. Before anything is sent to the AI, phone numbers and emails are masked. Free cloud tiers may use prompts to improve their models, so avoid sending real client data there; for that, use the local model.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | 3000 | Set automatically by Render |
| `NODE_ENV` | development | `production` on servers |
| `LOG_LEVEL` | info | `debug` / `info` / `warn` / `error` |
| `RATE_LIMIT_PER_MIN` | 20 | AI requests per IP per minute |
| `MAX_BODY_BYTES` | 65536 | Max request body size |
| `TRUST_PROXY` | true | Read client IP from `X-Forwarded-For` |
| `OPENAI_BASE_URL` / `GEMINI_API_KEY` / `GROQ_API_KEY` | – | AI provider; set at most one (paid `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` are also supported) |
| `AI_MODEL` | provider default | e.g. `gemini-2.5-flash`, `llama-3.3-70b-versatile`, `qwen2.5:3b` |
| `AI_TIMEOUT_MS` | 20000 | AI request timeout |
| `AI_MAX_CHARS` | 8000 | Max text sent to the AI |

## Endpoints

| Route | Purpose |
|---|---|
| `GET /` | App |
| `GET /healthz` | Liveness check. Returns `{"status":"ok"}`; Render's health check uses this |
| `GET /api/health` | Readiness check: version, uptime, Node version, whether AI is configured |
| `GET /api/analyze` | Returns `{"enabled": true\|false}` |
| `POST /api/analyze` | Body `{"text": "...", "known": [...]}`. Returns `{"provider", "items"}` |

Possible error codes: 400 (invalid input), 405, 413 (too large), 415 (not JSON), 429 (rate limited), 502 (provider error), 503 (AI not configured), 504 (timeout).

## Deploy

### Render (free): recommended

**Option 1: Blueprint (one click)**
1. Push this folder to a GitHub repo.
2. On Render, go to **New + → Blueprint**, select the repo, and click **Apply**. `render.yaml` sets up the build, `npm start` and the `/healthz` health check.
3. Optional: in the service's **Environment** tab, add `GEMINI_API_KEY` or `GROQ_API_KEY`.

**Option 2: Manual web service**
- Runtime: Node
- Build: `npm install --omit=dev`
- Start: `npm start`
- Health check path: `/healthz`
- Instance type: Free

On the free plan the service sleeps after about 15 minutes without traffic, so the first request after that takes roughly 30–50 seconds. Open the URL a minute before a demo.

### Vercel
```bash
npx vercel --prod
```
`api/analyze.js` becomes the AI function automatically. Add `GEMINI_API_KEY` under **Settings → Environment Variables**, then redeploy. `/healthz` is Render/Docker only; on Vercel, use `/api/analyze` (GET) to check AI status.

### Docker (Railway, Fly.io, Koyeb, Cloud Run…)
```bash
docker build -t briefready . && docker run -p 3000:3000 --env-file .env briefready
```

### Check a deployment
```bash
curl https://YOUR-APP/healthz        # {"status":"ok"}
curl https://YOUR-APP/api/health     # version, uptime, ai provider
```
Then open the app and click **Run evaluation**. All cells should be green except the one red blind-run score (55.6%).

## Production notes

- **Security.** Static files are served from an allow-list, so `server.js`, `.env` and `lib/` are never exposed. Responses carry a strict Content-Security-Policy, `nosniff`, `X-Frame-Options: DENY` and a referrer policy. Request bodies are size-limited and the AI endpoint is rate-limited.
- **Logging.** One JSON line per request: request id, path, status and duration. The client's text is never logged; only its length. Every response carries an `X-Request-Id` header.
- **Performance.** Static files are gzipped in memory and served with ETag / 304. The engine analyses 42 requests in about 15–20 ms. A 20,000-character chat stays well under the 1.5 s limit the test suite enforces.
- **Reliability.** The server shuts down gracefully on SIGTERM. AI calls time out and fall back cleanly to the rules result. Browser storage (cache and learned words) is wrapped in try/catch.

## Changelog: v4

Bugs fixed (found by probing the engine with real conversations):
- "No login needed" was marked **Confirmed: login**. Negation is now detected in English, Hinglish and Hindi.
- "Payment gateway in phase 2" was treated as in scope; "maybe later a mobile app" was dropped entirely.
- "Theme is up to you" became a Confirmed design. "website or maybe an app" and "Android or iOS?" were Confirmed.
- "under 5k" lost its qualifier; "around 30k", "up to 8,000 max", "25k max", "mid-January", "end of January" and "before Diwali" were missed.
- Hindi (Devanagari) produced no items at all, because JavaScript's `\b` does not work on Devanagari.
- "We can provide feedback within a day" became a content item and a deadline; event dates were flagged as deadlines.
- "warm regards" and "Best," were flagged as vague wording.
- "Rahul:/Aman:" transcripts were not treated as chats, so the freelancer's words counted as evidence.
- US-format WhatsApp dates (mm/dd) produced an invalid date. "iOS" was shown as "IOS".
- "Budget 20k. Actually 25k max" was reported as a conflict instead of a correction.
- The server reset the connection on oversized bodies instead of returning 413.

Added:
- Clause-level context pass (negation, later/optional, choice, uncertainty, delegation).
- Approximate budgets and dates, Hindi rules, typo matching.
- Every deliverable is captured, not just the first.
- Prioritised questions, and a brief with *Out of scope* and *Later / optional* sections.
- Zero-dependency production server, health checks, logging, rate limiting and timeouts.
- `.env.example`, Render Blueprint, Dockerfile, a 16-test suite and the 12-case Set C.
