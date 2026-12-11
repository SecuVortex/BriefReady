import Link from "next/link";
import { HeroProductStage, LiveProofInteractive } from "@/components/hero-showcase";
import "./landing.css";
import accuracy from "../../public/accuracy.json";

type Summary = { messages: number; recall: number | null; precision: number | null; avgQuestions: number | null };
const real = accuracy as unknown as {
  engineVersion: string; measuredAt: string; target: number; collected: number;
  byLanguage: Record<string, number>; rules: { all: Summary; untuned: Summary };
  ai?: { model: string; all: Summary }; baseline?: { engineVersion: string; measuredAt: string; rules?: Summary; ai?: Summary };
};
const pct = (v: number | null | undefined) => (typeof v === "number" ? `${v}%` : "—");

export default function HomePage() {
  return (
    <div className="landing-root">
      <header className="site-nav">
        <div className="container site-nav__inner">
          <Link className="brand" href="/" aria-label="BriefReady home">
            <span className="brand__mark" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6" />
                <path d="m9 15 2 2 4-4" />
              </svg>
            </span>
            <span>BriefReady</span>
          </Link>

          <nav className="site-nav__links" aria-label="Primary">
            <a href="#workspace">Workspace</a>
            <a href="#metrics">Benchmarks</a>
            <a href="#proof">Live Proof</a>
            <a href="#how">Architecture</a>
          </nav>

          <div className="site-nav__actions">
            <Link className="btn btn--outline btn--nav" href="/studio">
              Open Studio
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="hero">
          <div className="container hero__stack">
            <h1>Verify every word before you quote.</h1>
            <p className="lead">Turn messy client chats into verified briefs, roadmaps, and export files.</p>
            <div className="hero__actions">
              <Link className="btn btn--primary" href="/studio">
                Open BriefReady Studio
              </Link>
              <a className="btn btn--quiet" href="#proof">
                See 42-case proof
              </a>
            </div>

            <HeroProductStage />
          </div>
        </section>

        <section className="band band--surface" id="workspace">
          <div className="container split-feature">
            <div className="split-feature__copy">
              <h2>BriefReady Studio, backed by proof.</h2>
              <p className="lead">Three coordinated panes turn raw WhatsApp exports into signed deliverables.</p>
              <ul className="feature-list">
                <li>
                  <strong>Organized conversation history</strong>
                  <span>Switch across client threads or upload exported .txt logs without leaving the studio.</span>
                </li>
                <li>
                  <strong>Streaming OpenUI evidence tables</strong>
                  <span>Every confirmed requirement carries its exact character offset and verbatim quote.</span>
                </li>
                <li>
                  <strong>Instant progress and export files</strong>
                  <span>Download verified Markdown briefs, delivery roadmaps, questions, and HTML reports.</span>
                </li>
              </ul>
            </div>

            <figure className="detail-frame" data-slot="demo-2" data-kind="product">
              <img
                src="/screens/studio-preview.png"
                alt="BriefReady split-view preview showing a verified project brief ready to copy or download"
                width={2880}
                height={1800}
                loading="lazy"
              />
            </figure>
          </div>
        </section>

        <section className="band band--tight" id="metrics" aria-labelledby="benchHeading">
          <div className="container">
            <div className="section-head">
              <div>
                <h2 id="benchHeading">Measured across forty-two requests.</h2>
                <p className="lead">From our own bundled test cases. Real client messages are measured separately below.</p>
              </div>
            </div>
            <dl className="figures">
              <div>
                <dt>quotes verified at exact offsets</dt>
                <dd className="figure-accent">100%</dd>
              </div>
              <div>
                <dt>invented facts in briefs</dt>
                <dd>0</dd>
              </div>
              <div>
                <dt>rule engine per request (42 test cases, max)</dt>
                <dd>&lt;25 ms</dd>
              </div>
            </dl>
            <div className="real-accuracy" aria-labelledby="realHeading">
              <h3 id="realHeading">On real client messages</h3>
              {real.collected === 0 ? (
                <p>
                  Not measured yet: {real.collected} of {real.target} real messages collected (English, Hinglish and Hindi). The first run
                  happens before any tuning and is kept as the baseline.
                </p>
              ) : (
                <>
                  <p>
                    {real.collected} of {real.target} collected (en {real.byLanguage.en ?? 0}, Hinglish {real.byLanguage.hinglish ?? 0}, Hindi{" "}
                    {real.byLanguage.hi ?? 0}). Rule engine {real.engineVersion}, measured {real.measuredAt.slice(0, 10)}.
                  </p>
                  <dl className="figures figures--small">
                    <div><dt>found (recall)</dt><dd>{pct(real.rules.all.recall)}</dd></div>
                    <div><dt>correct (precision)</dt><dd>{pct(real.rules.all.precision)}</dd></div>
                    <div><dt>questions per message</dt><dd>{real.rules.all.avgQuestions ?? "—"}</dd></div>
                    {real.ai && <div><dt>with AI review ({real.ai.model})</dt><dd>{pct(real.ai.all.recall)}</dd></div>}
                  </dl>
                  {real.baseline?.rules && (
                    <p className="real-accuracy__baseline">
                      Before tuning ({real.baseline.measuredAt.slice(0, 10)}): found {pct(real.baseline.rules.recall)}, correct {pct(real.baseline.rules.precision)}.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        <section className="band band--surface" id="proof">
          <div className="container">
            <LiveProofInteractive />
          </div>
        </section>

        <section className="band" id="how">
          <div className="container">
            <div className="section-head">
              <div>
                <h2>How it stays honest.</h2>
                <p className="lead">Six verification checks enforced before any line enters a brief.</p>
              </div>
            </div>
            <div className="honesty-rows">
              <div className="honesty-row">
                <h3>Evidence first</h3>
                <p>Every confirmed or unclear point stores its verbatim quote and exact character offsets.</p>
              </div>
              <div className="honesty-row">
                <h3>Quote verifier</h3>
                <p>Paraphrases, guesses, and freelancer replies are blocked before reaching your brief.</p>
              </div>
              <div className="honesty-row">
                <h3>Confirmed scope only</h3>
                <p>Project briefs and roadmaps read only verified client statements, never AI assumptions.</p>
              </div>
              <div className="honesty-row">
                <h3>Twelve decision slots</h3>
                <p>Missing gaps follow a structured checklist tailored to web, mobile, branding, or marketing.</p>
              </div>
              <div className="honesty-row">
                <h3>OpenUI and deterministic tools</h3>
                <p>Generative UI streams live components backed by our offline rule engine, which answers in milliseconds.</p>
              </div>
              <div className="honesty-row">
                <h3>Cloud and login ready</h3>
                <p>Runs via OpenUI Gateway or OpenRouter today, with account sign-in ready for Phase 2.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="band band--surface band--tight">
          <div className="container close-band">
            <div>
              <h2>Ready to scope your next request.</h2>
              <p className="lead">Open BriefReady Studio and generate verified client files in seconds.</p>
            </div>
            <Link className="btn btn--outline" href="/studio">
              Open BriefReady Studio
            </Link>
          </div>
        </section>
      </main>

      <footer className="mast-footer">
        <div className="container">
          <div className="mast-footer__top">
            <span className="mast-footer__wordmark">BriefReady</span>
            <nav className="mast-footer__links" aria-label="Footer">
              <Link href="/studio">BriefReady Studio</Link>
              <a href="#proof">Live Proof</a>
              <a href="#how">Architecture</a>
            </nav>
          </div>
          <div className="mast-footer__bottom">
            <span>BriefReady by Team CodeHelper, CodeCrafters India 2026</span>
            <span>Built with Next.js, OpenUI, and a Verbatim Quote Verifier</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
