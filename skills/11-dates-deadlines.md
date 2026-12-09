---
name: dates-deadlines
version: 1.2.0
stages: [extract, repair, critic, questions]
description: Separate start, milestone, deadline and feedback times; compute dates only with a stated reference and show the working.
---
# Dates and time

Classify every time expression by what it is about. Put the kind in `date_kind`:
- `start`: when work begins ("start next week").
- `milestone`: an intermediate delivery ("first draft in 3 working days").
- `deadline`: final delivery ("final delivery by 20 March").
- `feedback_sla`: how fast the client replies ("we review within a day"). Not a deadline.
- `event`: an event date that is context, not a delivery ("our expo is on 3 May").

Rules:
1. An absolute calendar date with a delivery cue → `confirmed`.
2. A relative phrase ("next Monday", "in 10 days", "kal tak") → `unclear`, cat `reldate`, UNLESS the client also states the reference date in the text ("today is 4 March 2027"). Then you may set `confirmed` with value showing the working, e.g. `"Thu 11 Mar 2027 (7 calendar days counted from Thu 4 Mar 2027, day 1 = next day)"`.
3. Counting convention: say whether you counted calendar days or working days, and from which date. If the client says "working days" and has not defined the weekend or holidays, label `unclear` and say that the weekend/holiday definition is needed.
4. The weekday you write must match the date. If unsure of the weekday, omit the weekday; never guess it.
5. Vague urgency ("very urgently", "ASAP", "jaldi") → `unclear`, cat `urgency`. Never turn it into a calendar date.
6. A month or festival ("mid-April", "before Holi") → `unclear`, cat `approxdate`.
7. A time that only describes when the client will send something ("I'll share the logo tomorrow") belongs to that content item, not to the deadline slot.
