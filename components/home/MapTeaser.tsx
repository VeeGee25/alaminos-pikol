import Link from "next/link";
import { VenuesMap } from "@/components/venues/VenuesMap";
import { getHomeVenues } from "@/lib/home/queries";
import { getMapVenues } from "@/lib/venues/map";

/** The venues on a map, under their cards. Nothing when none has a pin. */
export async function MapTeaser() {
  const venues = await getMapVenues(getHomeVenues).catch(() => null);
  if (!venues) return <p className="text-muted">We couldn&apos;t load the map. Refresh to try again.</p>;
  if (venues.length === 0) return null;
  return (
    <div id="map" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-muted">Select a pin to see the venue.</p>
        <Link href="/map" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-deep underline underline-offset-4">
          Open full map
        </Link>
      </div>
      <VenuesMap venues={venues} showList={false} tapToUse className="h-[22rem] md:h-[28rem]" />
    </div>
  );
}
