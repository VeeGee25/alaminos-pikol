import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return <ComingSoon title="Privacy policy">We&apos;ll publish this before launch.</ComingSoon>;
}
