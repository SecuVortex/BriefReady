import { HeroBench } from "@/components/bench/HeroBench";
import { BenchHeader } from "@/components/bench/BenchHeader";
import { HallucinationDiff } from "@/components/bench/HallucinationDiff";
import { LiveBench } from "@/components/bench/LiveBench";
import { ScrollReveal } from "@/components/bench/ScrollReveal";
import { SlotSimulator } from "@/components/bench/SlotSimulator";
import { SurfaceShowcase } from "@/components/bench/SurfaceShowcase";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import "./landing.css";
import "./bench.css";
import "./bench-sections.css";

export default function HomePage() {
  return (
    <div className="landing-root bench-root">
      <a className="bench-skip sr-only" href="#main">
        Skip to content
      </a>

      <BenchHeader />
      <ScrollReveal />

      <main id="main">
        <HeroBench />
        <LiveBench />
        <HallucinationDiff />
        <SlotSimulator />
        <SurfaceShowcase />

        <section className="closing" aria-labelledby="closing-title">
          <div className="closing__inner" data-reveal>
            <div className="closing__copy">
              <p className="closing__eyebrow">One message is all it takes</p>
              <h2 id="closing-title">Verify your next client message in 10 seconds.</h2>
            </div>
            <div className="closing__actions">
              <Link className="bench-cta" href="/studio">
                <span className="bench-cta__inner">
                  Open BriefReady Studio
                  <ArrowRight size={16} aria-hidden="true" />
                </span>
              </Link>
              <a className="bench-ghost" href="#workbench">
                Run the live bench
                <span aria-hidden="true">↓</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="bench-footer" aria-label="Site footer">
        <div className="bench-footer__row">
          <div className="bench-footer__brand">
            <span className="bench-brand__mark" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <path d="M14 2v6h6" />
                <path d="m9 15 2 2 4-4" />
              </svg>
            </span>
            <div>
              <strong>BriefReady</strong>
              <span>No invented facts. No hidden assumptions.</span>
            </div>
          </div>
          <nav className="bench-footer__links" aria-label="Footer">
            <Link href="/studio">BriefReady Studio</Link>
            <a href="#xray-demo">X-Ray Bench</a>
            <a href="#slot-simulator">Simulator</a>
            <a href="#surfaces">Agent Skill</a>
            <Link href="/api/health">API Health</Link>
          </nav>
        </div>
        <div className="bench-footer__row bench-footer__row--base">
          <span>Built by Team CodeHelper · BriefReady</span>
          <span>Offline rule engine · optional BYOK · ₹ INR first</span>
        </div>
      </footer>
    </div>
  );
}
