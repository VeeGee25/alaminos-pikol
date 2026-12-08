import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Open Play" };

export default function OpenPlayPage() {
  return <ComingSoon title="Open Play">Upcoming group sessions with spots left.</ComingSoon>;
}
