import { SharePortal } from "@/components/share-portal";
import type { Metadata } from "next";
import { Suspense } from "react";
import "../share.css";

const TITLE = "Client sign-off — BriefReady";
const DESCRIPTION = "Review the verified scope, ₹ INR milestones, and approve the project in one link.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "BriefReady", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<main className="share-shell"><div className="share-card">Loading sign-off view…</div></main>}>
      <SharePortal shareId={id} />
    </Suspense>
  );
}
