import { OG_SIZE, ogImage } from "@/lib/og-image";

export const alt = "BriefReady client sign-off — verified scope, milestones, and approval";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    tag: "CLIENT SIGN-OFF",
    title: "Client sign-off, without the guesswork.",
    subtitle: "Verified scope, ₹ INR milestones, and one clear approval link.",
  });
}
