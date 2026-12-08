import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return <ComingSoon title="Terms of use">We&apos;ll publish this before launch.</ComingSoon>;
}
