---
name: budget
version: 1.1.0
stages: [extract, repair, critic, questions]
description: Keep targets, caps, ranges and per-unit prices distinct.
---
# Budget

Each amount is its own item with a `qualifier`:
- `exact`: "Budget is ₹40,000".
- `target`: "around ₹40k", "approx 40k", "lagbhag 40 hazaar". Label `confirmed` with qualifier `target`.
- `max`: "do not cross ₹45,000", "up to 45k max", "not more than", "45k tak". Label `confirmed` with qualifier `max`.
- `min`: "at least ₹10k".
- `range`: "₹20–25k".
- `per_unit`: "₹500 per post", "1500 per video".
- "flexible", "reasonable", "cheap", "low budget" → `unclear`, cat `budget`.

A target and a cap in the same request are NOT a conflict. Report both; never merge them into one number.
Payment terms ("50% advance", "bank transfer after order") are separate confirmed budget items.
