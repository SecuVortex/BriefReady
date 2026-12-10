# Runtime skills

These files are the instructions the AI model receives inside BriefReady's orchestration pipeline (`lib/orchestrator.js`). They are composed into a system prompt per stage by `lib/skills.js`.

- Front matter: `name`, `version` (semver; bump on every change), `stages` (which pipeline stages load it), `description`.
- Stages: `extract`, `repair`, `critic`, `missing`, `missing_repair`, `questions`, `questions_repair`.
- `missing` (skill `16-missing-explainer`) rewrites the engine's reason for each unsettled slot so it is specific to the job. `lintMissing` in `lib/validate.js` checks it; any entry that fails keeps the engine text. Turn it off with `ORCH_EXPLAIN_MISSING=false`.
- Every run records `name@version` of each skill in its audit log, so a behaviour change can be traced to a skill change.

Rules for editing:
1. Each rule must be checkable. If code can check it, add the check to `lib/validate.js` too. The skill explains the rule; the validator enforces it.
2. Examples in skills must NOT reuse texts from `test/fixtures/weak-areas.js` or `evalset.js`. Otherwise the evaluation measures memorisation.
3. Keep skills short. A stage prompt above ~1,800 words is a smell.
4. After editing, run `npm test` and, with a key, `npm run eval:ai`.
