import BriefStudio from "@/components/brief-studio";
import { Suspense } from "react";
import "./studio.css";

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="studio-loading-screen">Loading BriefReady Studio…</div>}>
      <BriefStudio />
    </Suspense>
  );
}
