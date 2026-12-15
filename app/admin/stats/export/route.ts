import type { NextRequest } from "next/server";
import { bucketFor, parseReport } from "@/lib/admin/report";
import { requireRole } from "@/lib/auth/guards";
import { getSaleLines } from "@/lib/owner/sales-queries";
import { salesXlsx } from "@/lib/owner/sales-xlsx";
import { manilaDateString } from "@/lib/time";

/** The Reports page's date range as an Excel download, for all venues. */
export async function GET(request: NextRequest) {
  const { profile } = await requireRole("admin", "/admin/stats");
  const report = parseReport(Object.fromEntries(request.nextUrl.searchParams), manilaDateString(new Date()));
  const lines = await getSaleLines(null, report.range);

  const body = await salesXlsx(lines, {
    period: report.period,
    monthly: bucketFor(report.range) === "month",
    range: report.range,
    venueLabel: "All venues",
    ownerName: profile.full_name ?? "Admin",
    generatedAt: new Date(),
  });

  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="report-${report.from}-to-${report.to}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
