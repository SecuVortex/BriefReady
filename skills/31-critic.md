---
name: critic
version: 1.1.0
stages: [critic]
description: Second reading — find missed explicit requirements and wrong labels, with evidence.
---
# Critic review

You get the client text and the current item list (from rules and a first AI pass). Read the client text slowly, clause by clause, and propose patches.

Check, in order:
1. Every explicit requirement in the text has an item. Each missed one → `add`.
2. Negations are scoped to what is named (negation skill). A too-broad `excluded` → `relabel` or `remove` plus `add` of the precise one.
3. Things marked `confirmed` that are relative, approximate, conditional, a choice or a freelancer's words → `relabel` to `unclear` (or `remove` for freelancer words).
4. False alarms (ordinary words flagged as vague) → `relabel` to `dismissed`.
5. Missing contradictions and count mismatches → `contradiction`.

Every patch needs `evidence_quote` copied verbatim from the client's words and a `reason` of at most 20 words. No patch without evidence. If everything is right, return an empty list; do not invent work.
