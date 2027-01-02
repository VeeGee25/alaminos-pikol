import type { Metadata } from "next";
import { after } from "next/server";
import { Suspense } from "react";
import { EmptyList } from "@/components/admin/EmptyList";
import { HoldNewReports } from "@/components/admin/HoldNewReports";
import { ListToolbar } from "@/components/admin/ListToolbar";
import { ReportCard } from "@/components/admin/ReportCard";
import { ReportToast } from "@/components/admin/ReportToast";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { PageHeader } from "@/components/owner/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { KIND_LABELS, parseKind, viewQuery } from "@/lib/reports/inbox";
import { purgeOldScreenshots, SCREENSHOT_DAYS } from "@/lib/reports/purge";
import { getProblemReports, REPORTS_PAGE_SIZE, REPORTS_READ_LIMIT } from "@/lib/reports/queries";

export const metadata: Metadata = { title: "Problems · Admin" };

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

async function ProblemsContent({ searchParams }: PageProps<"/admin/problems">) {
  await requireRole("admin", "/admin/problems");
  after(purgeOldScreenshots);
  const sp = await searchParams;
  const resolved = one(sp.filter) === "resolved";
  const kind = parseKind(one(sp.kind));
  const q = one(sp.q).trim().slice(0, 100);
  const now = new Date();
  const { reports, page, total, openCount, resolvedCount, capped } = await getProblemReports({
    resolved,
    kind,
    q,
    page: Math.max(1, Number.parseInt(one(sp.page), 10) || 1),
  });
  const params = { filter: resolved ? "resolved" : "", kind: kind ?? "", q };
  const view = viewQuery(new URLSearchParams({ ...params, page: page > 1 ? String(page) : "" }).toString()).toString();
  const filtered = Boolean(kind || q);

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader
        title="Problems"
        description={`Problem reports, questions and requests people sent. Screenshots are deleted after ${SCREENSHOT_DAYS} days.`}
      />
      <LinkTabs
        variant="underline"
        label="Filter reports"
        items={[
          { href: "/admin/problems", label: "Open", icon: "bell", active: !resolved, count: openCount || undefined },
          { href: "/admin/problems?filter=resolved", label: "Resolved", icon: "check", active: resolved, count: resolvedCount || undefined },
        ]}
      />

      {((resolved ? resolvedCount : openCount) > 0 || filtered) && (
        <ListToolbar
          path="/admin/problems"
          params={params}
          filters={[
            {
              name: "kind",
              label: "Type",
              icon: "chat",
              none: "",
              options: [["", "All types"], ...Object.entries(KIND_LABELS)],
            },
          ]}
          searchLabel="Search reports"
          placeholder="Name, words or page"
          page={page}
          pageSize={REPORTS_PAGE_SIZE}
          total={total}
          noun={["report", "reports"]}
        />
      )}
      {capped && <p className="text-sm text-muted">Searching the newest {REPORTS_READ_LIMIT} reports only.</p>}

      {reports.length === 0 ? (
        <EmptyList
          text={filtered ? "No reports match this search and type." : resolved ? "Nothing resolved yet." : "You're all caught up."}
          clearHref={filtered ? (resolved ? "/admin/problems?filter=resolved" : "/admin/problems") : undefined}
        />
      ) : (
        <HoldNewReports
          key={view}
          loadedAt={now.toISOString()}
          items={reports.map((r) => ({
            id: r.id,
            createdAt: r.created_at,
            node: <ReportCard report={r} resolved={resolved} view={view} now={now} />,
          }))}
        />
      )}

      <ReportToast done={one(sp.done) || undefined} report={one(sp.report) || undefined} view={view} />
    </div>
  );
}

export default function AdminProblemsPage(props: PageProps<"/admin/problems">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProblemsContent {...props} />
    </Suspense>
  );
}
