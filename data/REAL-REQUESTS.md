# Real client requests

`data/real-requests.json` holds real messages that freelancers received from clients. They measure BriefReady on messages we did not write ourselves.

## Rules
1. Only real messages, shared with permission. Remove names, phone numbers, emails and addresses; keep everything else exactly as written (typos, Hinglish, Devanagari).
2. Label each message **before** looking at what BriefReady outputs for it.
3. Run the first measurement **before any tuning**: `node scripts/eval-real.js --freeze`. That run is stored as the baseline and is never overwritten. Later runs are compared against it.
4. Messages used to fix a bug stay in the set; mark them `"usedForTuning": true` so the results show both numbers.
5. Aim: 30 messages, at least 10 each in English, Hinglish and Hindi.

## One entry
```json
{
  "id": "r01",
  "lang": "en | hinglish | hi",
  "source": "WhatsApp, Dec 2026, web design client, shared with consent",
  "messageDate": "2026-12-08",
  "usedForTuning": false,
  "text": "the client's message exactly as received",
  "expected": [
    { "slot": "scope", "label": "confirmed", "quote": "5 pages" },
    { "slot": "design", "label": "unclear", "quote": "modern" },
    { "slot": "features", "label": "excluded", "quote": "login" }
  ]
}
```
- `slot`: deliverable, scope, features, content, design, responsibilities, deadline, budget, revisions, done, platform, ownership
- `label`: confirmed, unclear or excluded
- `quote`: the client's exact words that prove it (shortest span)

## Commands
- `node scripts/eval-real.js` — rule engine only, prints results and writes `public/accuracy.json` for the app.
- `node scripts/eval-real.js --ai` — also runs the full AI review (needs `OPENROUTER_API_KEY`).
- `node scripts/eval-real.js --freeze` — first run only: stores the baseline in `data/real-baseline.json`.
