import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

const CANVAS = "#f8f7f2";
const INK = "#0b1120";
const MUTED = "#5b6270";
const LINE = "#e2e0d8";
const COBALT = "#2563eb";
const EMERALD = "#059669";
const AMBER = "#d97706";
const CRIMSON = "#dc2626";

export function ogImage({ tag, title, subtitle }: { tag: string; title: string; subtitle: string }) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: CANVAS,
          color: INK,
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 56,
                height: 56,
                borderRadius: 14,
                background: INK,
                color: CANVAS,
                fontSize: 30,
                fontWeight: 700,
                marginRight: 16,
              }}
            >
              B
            </div>
            <div style={{ display: "flex", fontSize: 32, fontWeight: 700, letterSpacing: -0.6 }}>BriefReady</div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 18px",
              border: `1px solid ${LINE}`,
              borderRadius: 999,
              fontSize: 18,
              color: MUTED,
              letterSpacing: 2,
            }}
          >
            {tag}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 66, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2.4, maxWidth: 950 }}>
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 28, lineHeight: 1.4, color: MUTED, marginTop: 24, maxWidth: 880 }}>
            {subtitle}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ width: 46, height: 8, borderRadius: 4, background: EMERALD, marginRight: 10 }} />
            <div style={{ width: 46, height: 8, borderRadius: 4, background: AMBER, marginRight: 10 }} />
            <div style={{ width: 46, height: 8, borderRadius: 4, background: CRIMSON, marginRight: 10 }} />
            <div style={{ width: 46, height: 8, borderRadius: 4, background: COBALT }} />
          </div>
          <div style={{ display: "flex", fontSize: 20, color: MUTED }}>
            Nothing reaches the brief that the client did not say.
          </div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
