import type { Metadata } from "next";
import Link from "next/link";
import { ComingSoon } from "@/components/ui/ComingSoon";

export const metadata: Metadata = { title: "Search courts" };

export default function SearchPage() {
  return (
    <ComingSoon title="Search courts">
      Find courts free for your date, time and number of hours. Until then,{" "}
      <Link href="/venues" className="font-semibold text-primary hover:underline">
        browse all venues
      </Link>
      .
    </ComingSoon>
  );
}
