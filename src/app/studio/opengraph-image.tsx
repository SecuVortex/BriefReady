import { OG_SIZE, ogImage } from "@/lib/og-image";

export const alt = "BriefReady Studio — turn messy chats into verified briefs and INR milestones";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    tag: "STUDIO",
    title: "BriefReady Studio",
    subtitle: "Messy chats become verified briefs, user flows, coding specs, and ₹ INR milestones.",
  });
}
