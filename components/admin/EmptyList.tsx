import Link from "next/link";
import { Card } from "@/components/ui/Card";

/** An empty list that says why, and how to see everything again. */
export function EmptyList({ text, clearHref }: { text: string; clearHref?: string }) {
  return (
    <Card className="space-y-1 text-center text-sm text-muted">
      <p>{text}</p>
      {clearHref && (
        <Link href={clearHref} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          Clear search and filters
        </Link>
      )}
    </Card>
  );
}
