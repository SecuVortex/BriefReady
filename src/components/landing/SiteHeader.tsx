"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

const NAV_LINKS = [
  { href: "#workbench", label: "Live Sandbox" },
  { href: "#workspace", label: "Studio" },
  { href: "#architecture", label: "Architecture" },
  { href: "#proof", label: "42-Case Proof" },
];

export function SiteHeader() {
  return (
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
          {NAV_LINKS.map((item) => (
            <a key={item.href} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="site-nav__actions">
          <ThemeToggle />
          <Link className="btn btn--outline btn--nav" href="/studio">
            Open Studio
          </Link>
        </div>
      </div>
    </header>
  );
}
