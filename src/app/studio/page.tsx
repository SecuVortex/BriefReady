import BriefStudio from "@/components/brief-studio";
import type { Metadata } from "next";
import { Suspense } from "react";
import "./studio.css";

const TITLE = "BriefReady Studio — verified briefs and ₹ INR milestones";
const DESCRIPTION =
  "Turn messy client chats into verified briefs, user flows, coding specs, and ₹ INR milestones in one studio.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "BriefReady", type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="studio-loading-screen">Loading BriefReady Studio…</div>}>
      <BriefStudio />
    </Suspense>
  );
}
