import { OG_SIZE, ogImage } from "@/lib/og-image";

export const alt = "BriefReady — verified project briefs from messy client messages";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    tag: "BRIEFREADY",
    title: "Clients send vague messages. Stop quoting guesses.",
    subtitle: "Verified briefs, exact client quotes, and ₹ INR estimates before you send a price.",
  });
}
