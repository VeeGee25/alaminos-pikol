import type { Metadata } from "next";
import { Suspense } from "react";
import { VenueCard, VenueGridSkeleton } from "@/components/venues/VenueCard";
import { getVenueSummaries } from "@/lib/venues/queries";

export const metadata: Metadata = {
  title: "Pickleball venues",
  description: "Pickleball courts in Alaminos City with hours, rates and amenities.",
};

async function VenueList() {
  const venues = await getVenueSummaries();
  if (venues.length === 0) {
    return <p className="text-muted">No venues are listed yet. Check back soon.</p>;
  }
  return (
    <>
      <p className="text-sm text-muted">
        {venues.length} venue{venues.length === 1 ? "" : "s"}
      </p>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {venues.map((v) => (
          <li key={v.id}>
            <VenueCard venue={v} headingLevel="h2" />
          </li>
        ))}
      </ul>
    </>
  );
}

export default function VenuesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Pickleball venues</h1>
        <p className="mt-1 text-muted">Every court in Alaminos City on Alaminos Pikol.</p>
      </div>
      <Suspense fallback={<VenueGridSkeleton count={6} />}>
        <VenueList />
      </Suspense>
    </div>
  );
}
