import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Court map" };

export default function MapPage() {
  return <ComingSoon title="Court map">See every venue in Alaminos City on a map.</ComingSoon>;
}
