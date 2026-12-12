"use client";

import { Check, CircleSlash } from "lucide-react";
import { useState } from "react";

type Slot = { id: string; name: string; critical: boolean; story: string };

const SLOTS: Slot[] = [
  { id: "deliverable", name: "Deliverable", critical: true, story: "A “simple website” turned out to be a booking system with payments." },
  { id: "scope", name: "Scope", critical: true, story: "Eight pages were quoted; the client counted twelve in the sitemap." },
  { id: "features", name: "Features", critical: true, story: "Login was assumed by both sides, then billed as a change request." },
  { id: "deadline", name: "Deadline", critical: true, story: "“Next Friday” meant two different Fridays, and the launch slipped." },
  { id: "budget", name: "Budget", critical: true, story: "The client read “around ₹2k” as a hard cap, not a starting point." },
  { id: "content", name: "Content", critical: true, story: "Copy arrived three weeks late, after the design was approved." },
  { id: "done", name: "Acceptance / DoD", critical: true, story: "“Done” meant live on the domain, not files in a folder." },
  { id: "design", name: "Design direction", critical: false, story: "“Modern” needed four revision rounds before it was accepted." },
  { id: "revisions", name: "Revisions", critical: false, story: "Unlimited revisions turned a two-week job into two months." },
  { id: "platform", name: "Platform / hosting", critical: false, story: "No domain was set up, so launch waited on a third party." },
  { id: "responsibilities", name: "Approval / roles", critical: false, story: "Nobody owned sign-off, so feedback arrived from four people." },
  { id: "ownership", name: "Ownership", critical: false, story: "Source files were never handed over; the client paid twice." },
];

const START = new Set(["deliverable", "scope", "features"]);

export function SlotSimulator() {
  const [checked, setChecked] = useState<Set<string>>(() => new Set(START));
  const [story, setStory] = useState<Slot | null>(null);

  const score = SLOTS.reduce((sum, s) => (checked.has(s.id) ? sum + (s.critical ? 10 : 6) : sum), 0);
  const confirmed = SLOTS.filter((s) => checked.has(s.id)).length;
  const tone = score < 50 ? "crimson" : score < 80 ? "amber" : "emerald";
  const status = score < 50 ? "Not ready" : score < 80 ? "Needs clarification" : "Ready for review";
  const lock = score < 50 ? "Low" : score < 80 ? "Medium" : "High";

  const toggle = (slot: Slot) => {
    setStory(slot);
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(slot.id)) next.delete(slot.id);
      else next.add(slot.id);
      return next;
    });
  };

  return (
    <section className="ss" id="slot-simulator" aria-labelledby="ss-title">
      <div className="ss__inner">
        <div className="ss__head" data-reveal>
          <div>
            <p className="ss__eyebrow">12-slot readiness simulator · quote before you guess</p>
            <h2 id="ss-title">Twelve decisions. Every one of them changes the price.</h2>
          </div>
          <p className="ss__note">Click a slot to confirm it. 7 critical slots are worth 10 points; 5 standard slots are worth 6.</p>
        </div>

        <div className="ss-body">
          <div className="ss-grid" role="group" aria-label="Decision slots">
            {SLOTS.map((slot) => {
              const on = checked.has(slot.id);
              return (
                <button
                  key={slot.id}
                  type="button"
                  className="ss-card"
                  data-reveal
                  style={{ ["--reveal-i" as string]: SLOTS.indexOf(slot) }}
                  aria-pressed={on}
                  data-on={on}
                  onClick={() => toggle(slot)}
                  onMouseEnter={() => setStory(slot)}
                  onFocus={() => setStory(slot)}
                >
                  <span className="ss-card__top">
                    <span className="ss-card__pts">{slot.critical ? "10 pts · critical" : "6 pts · standard"}</span>
                    <span className="ss-card__state">
                      {on ? <Check size={13} aria-hidden="true" /> : <CircleSlash size={13} aria-hidden="true" />}
                      {on ? "Confirmed" : "Missing"}
                    </span>
                  </span>
                  <strong className="ss-card__name">{slot.name}</strong>
                </button>
              );
            })}
          </div>

          <aside className="ss-panel" aria-label="Readiness score" data-reveal>
            <div className="ss-meter">
              <div className="ss-meter__row">
                <span>Readiness score</span>
                <strong data-tone={tone}>{score}/100</strong>
              </div>
              <div
                className="ss-meter__track"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                aria-label="Readiness score"
              >
                <span className="ss-meter__fill" data-tone={tone} style={{ width: `${score}%` }} />
              </div>
              <p className="ss-badge" data-tone={tone}>
                {status} · {confirmed} of 12 confirmed
              </p>
            </div>

            <div className="ss-lock">
              <div className="ss-lock__row">
                <span>Quote lock confidence</span>
                <strong>{lock}</strong>
              </div>
              <div className="ss-lock__track">
                <span style={{ width: `${score}%` }} />
              </div>
            </div>

            <div className="ss-story" aria-live="polite">
              <span className="ss-story__label">What goes wrong</span>
              <p>{story ? story.story : "Hover or tap a slot to see the real-world failure it prevents."}</p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
