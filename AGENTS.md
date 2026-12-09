# AGENTS.md — rules for AI coding agents working on BriefReady.

Read this before changing code. These rules protect the product's one promise: **nothing reaches the brief that the client did not say.**

## Architecture in one screen
- `engine.js`: deterministic rule engine (browser + Node). Primary system. Always works offline.
- `lib/orchestrator.js`: optional AI pipeline. Stages: extract → validate → repair (≤2) → merge with rules → critic → cross-checks → questions → lint → repair (≤1) → template fallback.
- `lib/validate.js`: the checker. It decides; the model only proposes.
- `lib/openrouter.js`: OpenAI-compatible client (OpenRouter by default; any base URL via `ORCH_BASE_URL`).
- `skills/*.md`: instructions the runtime model receives, per stage, with versions.
- `lib/ai.js` + `/api/analyze`: older single-call fallback (non-OpenRouter providers). Keep it working.

## Invariants (never break; tests enforce them)
1. Every item has `quote === text.slice(start, end)`, and the quote lies in the client's own words (`engine.clientView`). Freelancer lines are never evidence.
2. The brief's Confirmed section is built only from `confirmed` items. Excluded and later/optional items have their own sections.
3. A model output never bypasses `lib/validate.js`. New AI fields need a validator before they are used.
4. On disagreement, the more conservative label wins (`unclear` > `confirmed`/`excluded`); confirmed vs excluded becomes `unclear` (cat `review`).
5. The critic may not upgrade a rules-flagged ambiguity to `confirmed`, and every critic patch needs a verified `evidence_quote`.
6. Values may not contain numbers the client did not write, except computed dates that show their working; weekday and date must agree.
7. Questions pass `lintQuestions` (no slop phrases, no emoji, no exclamation marks, one question mark, word limits, no invented numbers, quote the client's words when targeting an unclear item).
8. The client's text is never logged. Log lengths, counts, timings and codes only.
9. AI is optional. With no key every feature still works on rules.

## How to change behaviour
| You want to… | Do this |
|---|---|
| Teach the model a new rule | Edit or add a skill in `skills/`, bump its `version`. If code can check the rule, add the check to `lib/validate.js`. |
| Catch a new mistake deterministically | Add it to `lib/validate.js` (item check) or `crossChecks` (text-level check), with a test in `test/orchestrator.test.js` where the fake model makes that mistake. |
| Fix a rules-engine miss | Patch `engine.js`, add the case to `evalset.js` Set C or `test/run.js`, keep `npm test` green. |
| Change the model | Set `OPENROUTER_MODEL` / `OPENROUTER_FALLBACK_MODELS`. Do not hardcode model ids in code paths. |

## Never
- Never put texts from `test/fixtures/weak-areas.js` or `evalset.js` into skill examples (that turns the evaluation into memorisation).
- Never relax a validator to make a model pass. Fix the skill or the repair prompt instead.
- Never add an npm dependency without a strong reason; the server is zero-dependency on purpose.
- Never claim a metric you did not run. Report `npm run eval` and `npm run eval:ai` output as printed.

## Before you finish
```
npm test            # rules + server + orchestrator (fake OpenRouter)
npm run eval        # rules evaluation (42 cases)
npm run eval:ai     # 12 weak-area prompts, rules vs AI pipeline (needs OPENROUTER_API_KEY)
```

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
