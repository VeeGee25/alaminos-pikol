import type { Metadata } from "next";
import { after } from "next/server";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { PageHeader } from "@/components/owner/PageHeader";
import { DeleteReportForm } from "@/components/reports/DeleteReportForm";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { setReportResolved } from "@/lib/admin/actions";
import { requireRole } from "@/lib/auth/guards";
import { purgeOldScreenshots, SCREENSHOT_DAYS } from "@/lib/reports/purge";
import { getProblemReports } from "@/lib/reports/queries";
import { formatManila } from "@/lib/time";

export const metadata: Metadata = { title: "Problems · Admin" };

async function ProblemsContent({ searchParams }: PageProps<"/admin/problems">) {
  await requireRole("admin", "/admin/problems");
  after(purgeOldScreenshots);
  const { filter, done, report } = await searchParams;
  const resolved = filter === "resolved";
  const reports = await getProblemReports(resolved);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Problems"
        description={`What people reported. Screenshots are deleted after ${SCREENSHOT_DAYS} days.`}
      />
      <LinkTabs
        variant="underline"
        label="Filter reports"
        items={[
          { href: "/admin/problems", label: "New", icon: "bell", active: !resolved },
          { href: "/admin/problems?filter=resolved", label: "Resolved", icon: "check", active: resolved },
        ]}
      />

      {done === "failed" && <Alert tone="error">That didn&apos;t save. Please try again.</Alert>}
      {done === "deleted" && <Alert tone="success">Report deleted.</Alert>}
      {(done === "resolved" || done === "reopened") && typeof report === "string" && (
        <Alert tone="success">
          <form action={setReportResolved} className="flex flex-wrap items-center gap-3">
            {done === "resolved" ? "Marked resolved." : "Reopened."}
            <input type="hidden" name="id" value={report} />
            <input type="hidden" name="resolved" value={done === "resolved" ? "false" : "true"} />
            <SubmitButton variant="secondary" pendingText="Undoing…">
              Undo
            </SubmitButton>
          </form>
        </Alert>
      )}
      {reports.length >= 100 && <p className="text-sm text-muted">Showing the newest 100 reports.</p>}

      {reports.length === 0 ? (
        <Card className="text-center text-sm text-muted">{resolved ? "Nothing resolved yet." : "No new reports."}</Card>
      ) : (
        <ul className="space-y-3">
          {reports.map((r) => (
            <li key={r.id}>
              <Card className="space-y-3">
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
                  <span>
                    <strong className="text-text">
                      {r.reporter?.full_name ?? (r.user_id ? "Unnamed user" : "Visitor, not signed in")}
                    </strong>{" "}
                    on {r.page_path}
                  </span>
                  <time dateTime={r.created_at}>{formatManila(r.created_at, "MMM d, h:mm a")}</time>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{r.description}</p>
                {r.screenshotUrl && (
                  <a href={r.screenshotUrl} target="_blank" rel="noopener noreferrer" className="inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                    <img src={r.screenshotUrl} alt="Screenshot of the problem" className="max-h-48 rounded-lg border border-border" />
                  </a>
                )}
                {r.diagnostics && (
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer py-1 font-medium">
                      Diagnostics ({r.diagnostics.errors.length} errors)
                    </summary>
                    <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-all">
                      {JSON.stringify({ appVersion: r.app_version, ...r.diagnostics }, null, 2)}
                    </pre>
                  </details>
                )}
                <div className="flex flex-wrap items-start gap-2">
                  <form action={setReportResolved}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="resolved" value={resolved ? "false" : "true"} />
                    <SubmitButton variant="secondary" pendingText="Saving…">
                      {resolved ? "Reopen" : "Mark resolved"}
                    </SubmitButton>
                  </form>
                  <DeleteReportForm id={r.id} />
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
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
