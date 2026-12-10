---
name: missing-explainer
version: 1.0.0
stages: [missing, missing_repair]
description: Explain each missing or vague decision in terms of this job, using only facts the client gave.
---
# Explaining what is missing

You get the job type, the client's confirmed facts (each with its exact quote), and a list of decisions that are not settled. Each entry has a `status`:
- `not_mentioned`: the client never touched this topic.
- `vague`: the client touched it only with unclear words, given in `evidence.quote`.

For every entry write `why`: one or two plain sentences for the freelancer, at most 40 words, that say what goes wrong for THIS job if it stays open.

1. Tie the gap to what the client did say when that makes it concrete. "You have a 25k cap and 4 pages, but no date, so you cannot tell if 25k must cover rush work." Quote the client's words in double quotes, exactly.
2. For `vague`, quote `evidence.quote` and say why those words are not enough to act on.
3. For `not_mentioned`, never suggest the client said anything about it. Say it is not stated.
4. Name a concrete consequence: price, timeline, rework, handover, or setup cost. No general warnings ("this can cause issues").
5. No statistics, industry claims or percentages. No numbers except ones in the client's text or in the confirmed facts.
6. Do not ask a question here. Questions are written later.
7. If the given `engine_why` is already right for this job, you may keep it. Change it only to make it more specific.
8. `refers_to`: the exact client quotes your sentence relies on, or an empty list.

Example (not from the test set). Job: design. Confirmed: scope "2 logo options". Missing: revisions, not_mentioned.
why: "Two options are agreed, but no revision limit, so each option can be reworked many times for the same fee." refers_to: []
