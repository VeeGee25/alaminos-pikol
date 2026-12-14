import type { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { parseDate, parsePeriod, periodRange } from "@/lib/owner/sales";
import { getSaleLines } from "@/lib/owner/sales-queries";
import { salesXlsx } from "@/lib/owner/sales-xlsx";
import { manilaDateString } from "@/lib/time";

/** The Sales page's report as an Excel download. */
export async function GET(request: NextRequest) {
  const { userId, profile } = await requireRole("owner", "/owner/sales");
  const params = request.nextUrl.searchParams;
  const period = parsePeriod(params.get("period"));
  const range = periodRange(period, parseDate(params.get("date"), manilaDateString(new Date())));
  const venue = (await getOwnerVenueCourts(userId)).find((v) => v.id === params.get("venue"));
  const lines = await getSaleLines(userId, range, venue?.id);

  const body = await salesXlsx(lines, {
    period,
    range,
    venueLabel: venue?.name ?? "All venues",
    ownerName: profile.full_name ?? "Venue owner",
    generatedAt: new Date(),
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="sales-report-${period}-${range.from}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
