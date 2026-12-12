# BriefReady — Engineering Memory & Task Ledger

> Keep this file updated after every milestone. Any new AI agent picking up this project must read **`AGENTS.md`** and **`memory.md`** first before editing code.

---

## 1. Core Promise & Non-Negotiable Invariants (`AGENTS.md`)

BriefReady's foundational rule: **nothing reaches the verified project brief that the client did not say.**

- **`engine.js`** (v4.1): Deterministic offline rule engine (~17 ms across 42 requests). All 17 unit/invariant/server tests (`test/run.js`), 9 orchestrator tests (`test/orchestrator.test.js`), and 42 evaluation cases (`evalset.js`) MUST remain passing.
- **Verbatim Quote Guarantee:** Every extracted client item satisfies `quote === text.slice(start, end)` inside the client's lines (`engine.clientView`), never freelancer lines (`Me:` / `Aman:`).
- **OpenRouter Orchestrator & Skills (from `origin/main` commits `14d51c1`, `a0b8375`):** `lib/orchestrator.js`, `lib/validate.js`, `lib/openrouter.js`, `lib/skills.js`, `skills/*.md`, `api/orchestrate.js`.
- **Privacy & Keys:** Client messages must never be logged to stdout/telemetry; API keys stay strictly server-side inside `.env` (never committed or sent to browser).

---

## 2. Installed Stack, Skills & Tooling Context

- **Repository:** `https://github.com/SecuVortex/BriefReady.git` (`main`)
- **Workspace Path:** `d:\Personal\MY LEARNING\MY PROJECTS\BriefReady\code`
- **Framework & Packages (`package.json` v5.0.0):**
  - `next` `^16.3.0` (`16.5.1` Turbopack), `react` `19.2.3`, `react-dom` `19.2.3`, `typescript` `^5`
  - **OpenUI:** `@openuidev/react-ui` `0.20.3`, `@openuidev/react-headless` `0.20.3`, `@openuidev/lang-core` `1.3.0`, `@openuidev/react-lang` `1.3.0`, `@openuidev/intelligent-ui-library` `0.0.5`, `@openuidev/server` `^0.7.0`, `@openuidev/cli` `0.6.4`
  - **AI SDK:** `ai` `^7.0.111`, `@ai-sdk/openai` `^4.0.72`, `zod` `^4.4.3`, `lucide-react` `^0.511.0`, `zustand` `^4.5.5`
- **Installed Agent Skills (Read `SKILL.md` when working in each area):**
  - **OpenUI Skill:** `C:\Users\laksh\.agents\skills\openui\SKILL.md` (with `references/openui-lang.md`, `references/agent-interface.md`, `references/artifacts.md`, `references/dashboards.md`, `references/component-library.md`, `references/gateway.md`)
  - **Hallmark Design & Sloplint:** `C:\Users\laksh\.gemini\config\skills\hallmark\SKILL.md` (auditor: `node "C:\Users\laksh\.gemini\config\skills\hallmark\scripts\sloplint.mjs" src/app/landing.css src/app/page.tsx --genre modern-minimal --url http://localhost:3000/ --render`)
  - **Brainstorming Skill:** `C:\Users\laksh\.gemini\config\skills\brainstorming\SKILL.md`
  - **Git Pushing Skill:** `C:\Users\laksh\.gemini\config\skills\git-pushing\SKILL.md`
  - **Frontend / UI Skills:** `C:\Users\laksh\.gemini\config\skills\frontend-ui-engineering\SKILL.md`, `C:\Users\laksh\.gemini\config\skills\ui-states\SKILL.md`, `C:\Users\laksh\.gemini\config\skills\api-and-interface-design\SKILL.md`

---

## 3. Current Architecture & File Map (What Exists Right Now)

### Frontend & Next.js App (`src/`)
- `src/app/page.tsx` + `src/app/landing.css` + `src/components/hero-showcase.tsx`: Public showcase landing page (`/`) with interactive studio preview switcher (`public/screens/studio-overview.png`, `public/screens/studio-preview.png`), live 42-case evaluation runner, and quote tamper demo.
- `src/app/studio/page.tsx` + `src/app/studio/studio.css`: 3-pane **BriefReady Studio** powered by `@openuidev/react-ui` (`AgentInterface`), persistent local thread history (`src/lib/local-storage.ts`), `.txt` chat upload, model selector (`src/lib/models.tsx`), and right-hand floating **Workspace Dashboard** (`StudioRightWorkspace` in `src/components/brief-studio.tsx`).
- `src/components/brief-artifacts.tsx`: Artifact renderers for `create_project_artifact` (Formatted Markdown + Raw `.md` view + Copy/Download), `publish_project_dashboard` (`BlueprintDashboardView`), and `analyze_client_request` (`AnalysisReportView` + JSON + HTML export).
- `src/lib/library.ts` + `src/generated/spec.json`: Re-exports `@openuidev/intelligent-ui-library` (`Col`, `Row`, `Grid`, `Box`, `Card`, `Title`, `Text`, `Caption`, `Badge`, `Divider`, `List`, `ListItem`, `Markdown`, `Quote`, `Table`, `Chart`, `Button`, `@ToAssistant`, `Form`, `Input`, `TextArea`, `Select`, `SegmentedControl`, `Slider`, `Checkbox`, `RadioGroup`, `DatePicker`, `HtmlView`).
- `src/lib/tools.ts`: Server tools `publish_project_dashboard`, `analyze_client_request`, `create_project_artifact`.
- `src/lib/engine-bridge.ts`: Deterministic `engine.js` TypeScript wrapper + comprehensive Markdown/HTML/JSON builders (`project-brief.md`, `architecture-and-flows.md`, `delivery-roadmap.md`, `clarifying-questions.md`).

### Inference & Critical OpenRouter Findings (`src/app/api/chat/route.ts`, `src/lib/models.tsx`)
- **OpenRouter Free-Tier Behavior:** The OpenRouter key in `.env` is on the free tier (`50` free requests/day, `$0` paid credit). Paid models (like `openai/gpt-4o-mini`) return HTTP `402`.
- **Reasoning Delay Fix:** `nvidia/nemotron-3.5-lightning:free` and `nvidia/nemotron-3-ultra-550b-a55b:free` are reasoning models that burn tokens silently for 15–40s unless `reasoning: { effort: "none", exclude: true }` is sent to OpenRouter (`createOpenRouterClient()` custom `fetch`).
- **Default Model:** `DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-lightning:free"` with automatic retry onto `openrouter/free` (`FALLBACK_OPENROUTER_MODEL`) and deterministic offline fallback (`writeDeterministicChunks`).
- **Tool Loop Guard:** `prepareStep: ({ stepNumber }) => (stepNumber >= 1 ? { toolChoice: "none" } : undefined)` stops repeated tool calls after Step 0 (`~7–9s` total response!). Server auto-emits all 4 `create_project_artifact` files whenever `publish_project_dashboard` or `analyze_client_request` completes, plus wraps non-OpenUI or empty prose into valid OpenUI Lang (`buildFallbackOpenUIProgramFromTool`).

### API & Deployment Configs
- Existing API routes: `src/app/api/chat/route.ts` (`maxDuration = 60`), `src/app/api/frontend-token/route.ts`, `src/app/api/analyze/route.ts`, `src/app/api/health/route.ts`, `src/app/healthz/route.ts`.
- `.vercelignore` anchors root exclusions (`/test`, `/api`, `/server.js`, `/render.yaml`, `/Procfile`, `/Dockerfile`, `/.dockerignore`, `/.hallmark`, `/scripts`, `/AGENTS.md`) so `src/app/api/**` is never dropped on Vercel.

---

## 4. Current Git & Verification State

- **Last Pushed Commit (`origin/main`):** `f3cbf36` (`fix: anchor ignore rules so Next.js API routes deploy on Vercel`).
- **Uncommitted Local Improvements (awaiting user verification & upcoming refinement):** Modified `src/app/api/chat/route.ts`, `src/lib/tools.ts`, `src/lib/models.tsx`, `src/lib/library.ts`, `src/lib/engine-bridge.ts`, `src/lib/starters.tsx`, `src/components/brief-studio.tsx`, `src/components/brief-artifacts.tsx`, `src/app/studio/studio.css`, `src/hooks/use-persisted-model.ts`, `src/generated/spec.json`, `public/screens/studio-*.png`.
- **Latest Verified Run (end-to-end commercial build, Dec 10, 2026):**
  - `npm run typecheck`: PASS (`0` errors)
  - `npm run lint`: PASS (`0` errors, `8` `@next/next/no-img-element` warnings)
  - `npm test`: PASS (`test/run.js` `17/17`, `test/orchestrator.test.js` `9/9`)
  - `npm run eval`: PASS (`DEV`: 100%/0/100%, `SET B`: 100%/0/94.4%/97.4%, `SET C`: 100%/0/100%/100%)
  - `npm run build`: PASS (`13/13` static/dynamic routes compiled cleanly)
  - `cd backend && npm test`: PASS (`1/1` suite — workspace roles, revisions, branding, share sign-offs, payments, CORS & limits)
  - Hallmark `sloplint-render.mjs http://localhost:3000`: captured 5 viewport renders (`1280x800`, `1440x900`, `1920x1080`, `1440`/`375` full); 1 advisory Gate 58 finding (`104 words on one screen from y=3000` on existing landing copy)
  - Chrome CDP E2E (`e2e-next.cjs` + `e2e-share.cjs` against Next.js `:3000` + `backend/` `:4000`):
    - `/studio?starter=0`: `{ filesCount: 5, docPreview: true }`
    - OpenUI interactive form + persistence + Client Sign-Off: `{ formCheck: { hasSliders: 1, hasRadios: 7, hasCheckboxes: 1, inrMatches: 7 }, projectsBtnText: 'Projects (1)', shareUrlOk: true, approved: true }`

---

## 5. Locked Product Vision for Commercial Public Launch (Dec 10, 2026)

User requirements confirmed during brainstorming:
1. **No Manual Mode Switcher UI:** AI automatically infers whether the user is a **Founder/Builder** (startup/app/product pitch or doubts) or an **Agency/Freelancer** (client chat/WhatsApp/email scope audit). If ambiguous, the AI asks clearly via OpenUI quick-reply options.
2. **Interactive OpenUI Priority & Visualization:** Rich interactive OpenUI components (`Form`, `RadioGroup`, `SegmentedControl`, `Slider`, `Checkbox`, `Chart`, `Table`, `List(..., true)`, `@ToAssistant`) must drive intake, scoping, and live updates.
3. **India-First Product & Pricing Focus:**
   - Default currency **`₹ INR`** (with optional USD conversion toggle) using realistic Indian market pricing/hour estimates, GST-ready milestone splits (`40% Kickoff / 30% Beta / 30% Launch` or `50% / 50%`), UPI / Razorpay / Instamojo notes, WhatsApp & Hinglish support.
4. **High-Knowledge Exports (No Generic Thin Templates):**
   - Deeply specific, non-generic `project-brief.md`, `architecture-and-flows.md`, `delivery-roadmap.md`, `clarifying-questions.md`, **`coding-starter-prompt.md`** (tailored stack, DB schema, API routes, RBAC roles, security rules), rich `.json`, standalone branded `.html` / print-to-PDF, and **One-Click `.zip` Export Pack**.
5. **Collaboration, Saved Workspaces & Custom Agency Branding:**
   - **Saved Projects** workspace manager + **Custom Agency Branding** (studio name, logo mark, accent theme, footer/UPI payment note, branded exports).
   - **Shareable Client Sign-Off Link (`/share`)** where clients review verified scope, exclusions, milestones, answer open questions, or submit approval.
6. **Role-Based Auth & Future Payment Gateways:**
   - Auth/Billing are NOT day-1 paywall blockers; add **role-based access control** strictly where multiple roles exist (e.g., **Owner / Agency Editor** vs **Client Reviewer** on shareable sign-off links, and role permission architecture inside blueprints).
   - Future payment gateways: architect payment hooks to remain pluggable for **Razorpay**, **Instamojo**, or **Stripe**.
7. **Split Hosting Architecture:**
   - **Vercel:** Frontend application (`/` showcase, `/studio` OpenUI interface, `/share` client sign-off view).
   - **Render:** Dedicated backend folder/repo securely connected to the Vercel frontend.

---

## 6. Live Task Checklist

### Phase A — Foundation & Memory (Completed)
- [x] Fix OpenRouter free inference (`nvidia/nemotron-3.5-lightning:free`, disable slow reasoning chains, `prepareStep` loop guard).
- [x] Auto-publish 4 Markdown deliverables (`project-brief.md`, `architecture-and-flows.md`, `delivery-roadmap.md`, `clarifying-questions.md`) + Formatted Preview tabs.
- [x] Expand `StudioRightWorkspace` live dashboard (`Clarity %` meter, stats, progress, files, reminders, missing items).
- [x] Anchor `.vercelignore` root exclusions (`f3cbf36`) so Next.js `/api/*` routes deploy on Vercel.
- [x] Create `memory.md` and handoff prompt for cross-session continuity.

### Phase B — Backend DB & Split Repo Clarification (Completed)
- [x] **Backend Folder:** Dedicated `backend/` directory inside project treated as an independent Render repo (`d:\Personal\MY LEARNING\MY PROJECTS\BriefReady\code\backend`).
- [x] **Database Strategy:** Dual-mode persistent store (`PostgreSQL` via `DATABASE_URL` when deployed on Render, automatic local JSON store `backend/data/store.json` for zero-setup dev) persisting projects, versioned snapshots/revisions, custom agency branding, shareable `/share` sign-offs, role audit log, and pluggable payment ledger (`razorpay` / `instamojo` / `stripe` ready).
- [x] **Security & Roles:** Role-scoped `HMAC-SHA256` tokens (`owner` editor role vs `client` read/sign-off role) + strict CORS origin allowlist (`ALLOWED_ORIGINS`) + `X-Backend-Secret` server-to-server bridge between Vercel frontend and Render backend.

### Phase C — Dedicated Render Backend Repo & Security (Completed)
- [x] Created standalone `backend/` Git repository (`b0d5dc6`) with `package.json` (`pg` included), `server.js`, `lib/db.js` (dual-mode PostgreSQL + atomic local JSON store), `lib/crypto.js` (`HMAC-SHA256` role-scoped `owner` vs `client` tokens + `X-Backend-Secret` bridge), `lib/payments.js` (pluggable `razorpay` / `instamojo` / `stripe` intents), `render.yaml`, `Dockerfile`, `.env.example`, `README.md`, and passing `npm test` suite.
- [x] Ignored `/backend/` cleanly in root `.gitignore` and `.vercelignore`.

### Phase D — India-First Interactive OpenUI, Pricing Estimator & Deep Knowledge Exports (Completed)
- [x] Upgrade OpenUI library/prompt with interactive `Form`, `RadioGroup`, `Slider`, `Checkbox`, and automatic intent detection (Founder vs Agency, asking when unsure).
- [x] Build Indian Effort, Timeline & `₹ INR` Pricing Estimator (Phase 1 vs Phase 2 breakdown, GST/milestone schedule, UPI/Razorpay/Instamojo/Stripe-ready invoice block).
- [x] Upgrade exports into deep project-specific knowledge docs + tailored `coding-starter-prompt.md` + pure-TS one-click `.zip` bundle + branded print-to-PDF export.
- [x] Add Saved Projects switcher, Custom Agency Branding settings, and `/share/[id]` Client Sign-Off page connected securely to the Render backend (`backend/` on `:4000` with stateless fallback).

### Phase E — Full Verification & Deploy Sync (Verified Locally; Awaiting User Push Go-Ahead)
- [x] Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run eval`, `npm run build`, `backend` `npm test`, Hallmark `sloplint-render.mjs`, and Chrome CDP E2E across `/`, `/studio`, `/share/[id]`, and Render backend endpoints.
- [x] Upgraded `/` showcase with interactive `SiteHeader` (Obsidian/Paper theme switcher + accessible mobile drawer), `LiveWorkbench` (real browser `engine.js` offset tracing + `₹ INR` budget slider + GST/rail controls + 4 inspector tabs), `ArchitectureExplorer`, and 3-stage `HeroProductStage`.
- [x] Executed full 1,000-user live simulation across 3 rounds (`Round 1: 293 GOOD / 680 MIXED / 27 BAD` -> fixed all 8 raised issues across `/api/analyze`, `backend` rate limiting & branding sanitization, `/studio` heading/ARIA/hit-targets, `/share/[id]` blank signatory validation -> `Final: 1000 / 1000 GOOD, 0 issues`).
- [ ] Push final commits to GitHub (Vercel frontend + dedicated Render `backend/` repo) after user confirms local live preview.

### Phase J — Playwright QA Pass & Fixes (Done)
- [x] Playwright 1.65 audit of `/`, `/studio`, `/share/[bad]` at 1440×900 and 375×812: no console/page errors, no unnamed buttons, no missing `alt`, no horizontal scroll, all internal links 200. Flows: hero CTA, starters, composer, model list (8), sidebar collapse/expand, both dialogs (open, named close button, Escape), bad share token, mobile sidebar.
- [x] Fixed: branding was lost on reload when no Render backend is configured (`/api/branding` GET now returns `mode: "local-only"` and the studio keeps its browser copy).
- [x] Removed hamburger menu from mobile header. Mobile now shows desktop nav links directly; no drawer or toggle button.
- [x] New landing page "Forensic Scope Bench" (`src/app/bench.css`, `src/components/bench/BenchHeader.tsx`, `src/components/bench/HeroBench.tsx`): floating paper bar with Paper/Ink toggle, split hero, kinetic smell ticker, Raw ↔ X-Ray slider over a client message with real character offsets, evidence rail and risk callout. Studio route and engine untouched.
- [x] Mobile tap targets are at least 44 px (nav links, theme button, CTAs, footer links, slider); nav links scroll in one row with a fade mask.
- [x] Dashboard stat card without pricing now shows "— / No timeline" plus "No price or timeline yet. Add a budget in the chat to get a ₹ INR estimate and a delivery window." instead of a count under "Defined".
- [x] Chat context bug: the studio lost earlier client facts on follow-ups (message 2 analysed alone → "unknown" project, ₹43,000). `src/lib/thread-context.ts` now keeps each thread's client turns, `analyze_client_request` reads the merged text through AsyncLocalStorage, and a paste over 400 chars resets the thread. Verified: follow-up keeps Website for an NGO, ₹20,000, deadline 20 Dec, 9 missing, all quote offsets valid.
- [x] Studio + share polish: welcome text scaled down, starter cards in a readable 2×2 grid (horizontal strip on phones), mobile header no longer overlaps, drawer shortcuts for Projects/Branding, dialogs above the drawer, 44 px inputs and sticky dialog footers.
- [x] Backend repo `SecuVortex/briefready-backend` is live on GitHub with `/api/uptime` for UptimeRobot; the Render service still needs to be created by the owner.
- [x] Brand icons: `src/app/icon.svg` (scalable) and `src/app/favicon.ico` (64×64) stop the `/favicon.ico` 404; Next emits both `<link rel="icon">` tags.
- [x] `SurfaceShowcase` (`#surfaces`): light Web Studio card and ink Agensi agent card with a simulated terminal (scan_smells.py / verify_quotes.py / SKILL.md), Copy Agent Prompt, and a closing banner + footer with Team CodeHelper attribution.
- [x] `ScrollReveal` adds a one-time fade-up with staggered delays; respects `prefers-reduced-motion` and stays visible without JS. `Esc` clears the workbench highlight; `/` still focuses the custom editor.
- [x] Section A `HallucinationDiff` (`#hallucination-diff`): draggable compare curtain with snap buttons, pointer + touch + arrow-key control, crimson stamps on the generic side and verbatim/analogy/To-be-confirmed pills on the BriefReady side. The right panel starts at the divider, so its text stays readable.
- [x] Section B `SlotSimulator` (`#slot-simulator`): 12 slot cards (7 critical ×10, 5 standard ×6) starting at 30/100 with 3 confirmed, live score bar, status badge, quote lock confidence and a per-slot failure story on hover/click.
- [x] Section 2 `LiveBench` (`src/components/bench/LiveBench.tsx`): 4 preset client messages wired to `engine.js`, readiness arc gauge, verification shield, split canvas with two-way quote ↔ card highlighting, Evidence Audit / Confirmed-Only Brief / Client Questions tabs, copy-to-clipboard messages, and a `/` shortcut that scrolls in and focuses the editor. "Continue this in Full Studio" passes the message as `/studio?draft=…`; `DraftAutoSend` sends it once and clears the query. Thin custom scrollbars in `bench.css`.
- [x] Hero polish: theme swap now fades (260 ms), ticker phrase and tag move as one group and never fade fully out, mobile slider labels stay on one line.
- [x] Home CTA hover motion moved to an inner `span` so the link box never shifts under the pointer; header and hero buttons navigate on center click, bottom-edge click, Enter, and mobile tap (12/12 checks).
- [x] Social preview images per route: `opengraph-image` + `twitter-image` for `/`, `/studio` and `/share/[id]` (1200×630, built with `next/og`, shared builder `src/lib/og-image.tsx`). `metadataBase` uses `NEXT_PUBLIC_SITE_URL` (documented in `.env.example`, falls back to localhost).
- [x] Added OpenGraph + Twitter metadata in `layout.tsx`; `package.json` version is now 5.1.0 to match `/api/health`.

### Phase I — Orchestrator Model & Eval Exit Code (Done)
- [x] `lib/openrouter.js` default model is now `google/gemma-4-31b-it:free` with fallback `openrouter/free`; the old `google/gemini-2.5-flash` is retired and `nvidia/nemotron-3.5-lightning:free` does not list `response_format` (JSON mode 404s), so it fell back to random free models.
- [x] `.env` / `.env.example` set the same model. `scripts/eval-ai.js` now exits 1 when AI checks fail (`FAIL: AI pipeline passed 22/45 checks.`).
- [ ] Rerun after the OpenRouter free daily limit (50/day) resets; the last run scored rules 34/45, AI 22/45, mostly "Model did not return valid JSON".

### Phase H — Dialog Keyboard, Labels & Reopening Saved Projects (Done)
- [x] One `Escape` handler closes the saved-projects, branding and sign-off-link dialogs.
- [x] Each dialog X button has an `aria-label`; the saved-project row has an `Open` button with `aria-label`.
- [x] `Open` loads the saved payload into the workspace dashboard, exports, share and save (sets it as the active project); the rail shows a "Viewing saved" banner and returns to live chat on the next message.

### Phase G — Applied Plan Timeline & One Readiness Number (Done)
- [x] `plan-choice.ts` parses the dashboard form answer (`Update my plan…` / `Set budget to…`); `parsePlanChoice` + `resolveReadiness`.
- [x] `refineIndiaPricingEstimate` (in `india-pricing.ts`) re-applies budget, timeline and GST; `buildBlueprintMarkdownExports` accepts a pricing override.
- [x] `/api/chat` answers a form apply deterministically (no model call): re-publishes `publish_project_dashboard` + 5 artifacts with the applied timeline, so dashboard, brief files and `/share` agree.
- [x] `brief-studio.tsx` uses `resolveReadiness` in the dashboard, the saved project payload and the saved row of the active project.

### Phase F — Thread History Persistence (Done, Local Check Only)
- [x] `local-storage.ts`: `persistLocalThreadMessages` now returns success, retries with clipped text/tool payloads when the full thread does not fit in `localStorage`, and remembers the last thread (`briefready-openui-last-thread`).
- [x] `brief-studio.tsx`: `LocalThreadSync` saves on run end, on idle changes, and on `pagehide` / `visibilitychange` / unmount; new `RestoreLastThread` re-selects the saved thread on load (skipped when a `?starter=` run starts).

### Phase K — User-Tester Multi-Turn Chat, Engine Bounds & Render/Vercel Hardening (Done)
- [x] Fixed stateless follow-up wipeout in `src/app/api/chat/route.ts` (`buildCumulativeUserContext`): merges chronological user messages across turns so follow-ups like `"ok noe i got the deadline is 20 dec"` keep earlier NGO/CMS/budget context (`₹20,000`) instead of resetting to `unknown` (`₹43,000`).
- [x] Added `maxRetries: 0` + immediate `429` daily-quota failover in `src/app/api/chat/route.ts` (`~1–2s` deterministic OpenUI fallback vs ~15s retry loops), conversational follow-up banner, clickable `@ToAssistant` quick-reply buttons, and fixed double-numbered `List(..., "number")` items.
- [x] Fixed trailing stopword capture in `engine.js` (`"website for an ngo The"` -> `"website for an ngo"`) and suppressed duplicate `confirmed` overlaps under `likeref` hedges (`"like CMS"` no longer emits both unclear & confirmed CMS).
- [x] Replaced generic `"Store owner"` / 4-file boilerplate in `src/lib/engine-bridge.ts` with NGO/CMS-aware user flows (`causes/[slug]`, `admin/cms`, `api/cms/posts`, RBAC governance).
- [x] Hardened Vercel -> Render bridge (`src/lib/backend-client.ts`, `backend/lib/crypto.js`, `backend/.env.example`): raised timeout to `18s` for Render free-tier wakeups and accepted both `RENDER_BACKEND_SECRET` & `BACKEND_SHARED_SECRET`.
- [x] Verified live via `user-tester-e2e.cjs` (`t1Ms: 1973`, `t2Ms: 1097`, `0` console errors) + `e2e-share.cjs` + clean `.next` build.

### Phase L — Share Submit Reliability (Done, Verified in a Fresh Browser Profile)
- [x] `/api/share/[id]` GET and POST fall back to the signed token when the backend call fails (404, 401, timeout); before, a sleeping or stateless backend turned a valid link into "Access Unavailable".
- [x] A signed-token submit now returns a re-signed `clientToken`; `share-portal.tsx` swaps the URL token, so the answer survives a reload.
- [x] A failed submit shows an inline message and keeps the typed answers; the name-required alert and the saved banner scroll into view.
- [x] Checked in a fresh Playwright profile against a 404-only mock backend: create 201, view 200, approve without name 400 with message, approve 200 `approved` / `Asha Rao` / answers saved, reload still approved, 0 page errors. `npm test`, `npm run eval`, typecheck, lint and build pass.
- [x] Chat memory re-checked over 3 turns of one thread: `₹20,000`, website/NGO and `20 dec` stay in the reply. Threads live in the browser profile (`localStorage`) plus a 6 h server-side thread memory; a new browser profile or device starts empty.

### Phase M — Persistent Memory in the Render Backend (Done, Verified Across Two Browser Profiles)
- [x] Backend (`backend/`): added `threads` table and `GET /api/threads`, `GET /api/threads/:id`, `POST /api/threads`, `DELETE /api/threads/:id` (owner token scoped, isolated per workspace), in both JSON and Postgres stores. Raised the body limit for thread payloads to 4 MB.
- [x] Next: `src/app/api/threads/*` proxies to the backend.
- [x] Studio: `src/lib/thread-sync.ts` copies each finished chat to the backend and pulls missing chats into the sidebar on load (verified: browser A sent a chat, browser B with the same sync code showed it in the sidebar).
- [x] Projects dialog now shows a "Sync code" that copies or accepts a workspace token, so the same chats, projects and branding load in another browser.
- [x] `npm test`, `npm run eval`, typecheck, lint and build pass; backend `npm test` passes.

---

## 7. Copy-Ready AI Handoff Prompt

Use this prompt if switching to a fresh AI session:

> Continue building **BriefReady** inside `d:\Personal\MY LEARNING\MY PROJECTS\BriefReady\code` (Vercel Next.js frontend) and `d:\Personal\MY LEARNING\MY PROJECTS\BriefReady\code\backend` (dedicated Render backend repo).
> First read `AGENTS.md`, `memory.md`, and `package.json`.
> You MUST load and follow the installed extensions/skills before editing:
> - **OpenUI Skill:** `C:\Users\laksh\.agents\skills\openui\SKILL.md` (use `@openuidev/react-ui`, `@openuidev/intelligent-ui-library`, `@openuidev/lang-core`, `Form`, `RadioGroup`, `Slider`, `Checkbox`, `Chart`, `Table`, `@ToAssistant`)
> - **Hallmark Skill:** `C:\Users\laksh\.gemini\config\skills\hallmark\SKILL.md` (run `sloplint.mjs` with `--render` on `http://localhost:3000/`)
> - **Frontend UI Engineering:** `C:\Users\laksh\.gemini\config\skills\frontend-ui-engineering\SKILL.md`
> - **Git Pushing:** `C:\Users\laksh\.gemini\config\skills\git-pushing\SKILL.md`
> Key requirements: Keep `engine.js` verbatim-quote invariants passing (`npm test`, `npm run eval`). Keep OpenRouter free-tier reasoning bypass (`nvidia/nemotron-3.5-lightning:free`, `reasoning: { effort: "none", exclude: true }`, `prepareStep`). Build for India-first users (`₹ INR` estimator, GST/milestones, UPI/Razorpay/Instamojo/Stripe pluggable), AI auto-intent detection (no dual-mode UI switch), deep project-specific Markdown/JSON/HTML/ZIP/coding-prompt exports, Workspace Saved Projects + Custom Agency Branding, and `/share` role-scoped client sign-off links backed by the standalone `backend/` Render service. Update `memory.md` checklists as you finish each task and verify live on Chrome CDP before finishing.
