import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getApplicationsForAdmin, type ApplicationWithApplicant } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Owner applications" };

const STATUS = {
  pending: { tone: "warning", label: "Pending" },
  approved: { tone: "success", label: "Approved" },
  rejected: { tone: "error", label: "Rejected" },
} as const;

function ApplicationCard({ a }: { a: ApplicationWithApplicant }) {
  const s = STATUS[a.status];
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{a.business_name}</p>
          <p className="text-sm text-muted">
            {a.applicant?.full_name ?? "Unknown user"} · sent {formatManila(a.created_at, "MMM d, yyyy h:mm a")}
          </p>
        </div>
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted">Contact number</dt>
          <dd>
            <a href={`tel:${a.contact_number}`} className="text-primary hover:underline">
              {a.contact_number}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Venue address</dt>
          <dd>{a.venue_address}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Document</dt>
          <dd>
            {a.documentUrl ? (
              <a href={a.documentUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                Open document ↗
              </a>
            ) : (
              "None"
            )}
          </dd>
        </div>
        {a.admin_note && (
          <div>
            <dt className="text-xs text-muted">Note</dt>
            <dd>{a.admin_note}</dd>
          </div>
        )}
      </dl>
      {a.status === "pending" && <ReviewForm id={a.id} />}
    </Card>
  );
}

async function AdminApplicationsPageContent({ searchParams }: PageProps<"/admin/applications">) {
  const { reviewed: done } = await searchParams;
  await requireRole("admin", "/admin/applications");
  const apps = await getApplicationsForAdmin();
  const pending = apps.filter((a) => a.status === "pending");
  const reviewed = apps.filter((a) => a.status !== "pending");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Owner applications</h1>
        <Link href="/admin/owners/new" className={buttonClasses()}>
          Add court owner
        </Link>
      </div>
      {done === "approved" && <Alert tone="success">Approved. They can now list venues.</Alert>}
      {done === "rejected" && <Alert tone="success">Rejected. The applicant will see your note.</Alert>}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Waiting for review ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">No pending applications.</p>
        ) : (
          pending.map((a) => <ApplicationCard key={a.id} a={a} />)
        )}
      </section>
      {reviewed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Reviewed</h2>
          {reviewed.map((a) => (
            <ApplicationCard key={a.id} a={a} />
          ))}
        </section>
      )}
    </div>
  );
}

export default function AdminApplicationsPage(props: PageProps<"/admin/applications">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminApplicationsPageContent {...props} />
    </Suspense>
  );
}
