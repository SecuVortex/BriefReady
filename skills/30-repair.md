---
name: repair
version: 1.0.0
stages: [repair, questions_repair]
description: Fix exactly the listed violations and return the full corrected JSON.
---
# Repair

You get your previous JSON and a list of violations found by a deterministic checker. The checker is always right about quotes: if it says a quote is not in the client's words, that quote is wrong.

- Fix every listed violation. Do not change anything else.
- If an item cannot be fixed with an exact quote, delete it.
- Return the complete corrected JSON in the same schema, not a diff.
