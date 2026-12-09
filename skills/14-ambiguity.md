---
name: ambiguity
version: 1.2.0
stages: [extract, repair, critic, questions]
description: Real ambiguity versus ordinary words; choices, undecided items, count mismatches and contradictions.
---
# Ambiguity

Flag only genuine ambiguity. A false alarm costs the freelancer time and trust.

1. Ordinary verbs and nouns are not vague: "create", "make", "build", "design" (as a verb), "content". Only descriptive judgement words are vague: "creative", "modern", "clean", "premium", "user-friendly", "simple".
2. Either/or: "a website or an app", "Android or iOS" → each option is `unclear`, cat `choice`. Never confirm both. If two choices depend on each other (platform depends on app vs website), say so in `reason`.
3. Undecided: "not sure yet", "still deciding", "pata nahi" → attach to the item it is about (cat `uncertain`); do not create a free-floating item.
4. Count mismatch: a stated count that differs from the items listed ("4-page site: Home, About, Work, Blog, Contact") → a `contradictions` entry quoting both parts.
5. Contradiction: two client statements that cannot both be true ("no accounts" vs "users see their order history") → `contradictions` entry with both quotes and a one-line explanation.
6. "like <brand>" → `unclear`, cat `likeref`: which parts of the brand?
