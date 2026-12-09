---
name: negation-scope
version: 1.1.0
stages: [extract, repair, critic]
description: Exclusions apply only to what is named; exceptions and phases are kept apart.
---
# Negation, exceptions and phases

1. An exclusion covers exactly the thing named, nothing wider.
   - "No user sign-up, but staff need a login" → excluded: "user sign-up"; confirmed: "staff need a login". Never output a bare excluded "login" here.
   - Quote the most specific noun phrase: prefer "customer sign-up" over "sign-up".
2. "but", "except", "however", "only", "lekin", "par" start a new clause with its own polarity. Evaluate each clause separately.
3. Phases: a feature excluded "for now" / "in phase 1" and mentioned "maybe in phase 2" produces TWO items:
   - excluded (this phase), and
   - unclear, cat `future` (later phase, undecided).
4. Removing a payment METHOD does not remove the PURCHASE flow. "No card gateway; we take bank transfer" means ordering is still confirmed; bank transfer is a confirmed payment method; online gateway is excluded. Do not invent checkout steps.
5. Something required "from launch" / "from day one" is confirmed scope for this phase.
6. Hindi/Hinglish negation: नहीं, मत, बिना, nahi, nahin, mat, bina, "ki zarurat nahi".
