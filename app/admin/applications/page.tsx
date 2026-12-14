import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getApplicationsForAdmin, type ApplicationWithApplicant } from "@/lib/venues/queries";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";
import { Icon } from "@/components/layout/Icon";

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
      <PageHeader
        title="Owner applications"
        description="Review who wants to list courts, and invite owners yourself."
        actions={
          <LinkButton href="/admin/owners/new">
            <Icon name="plus" className="h-4 w-4" />
            Add court owner
          </LinkButton>
        }
      />
      {done === "approved" && <Alert tone="success">Approved. They can now list venues.</Alert>}
      {done === "rejected" && <Alert tone="success">Rejected. The applicant will see your note.</Alert>}
      <EditorSection id="pending" icon="clock" title={`Waiting for review (${pending.length})`}>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">No pending applications.</p>
        ) : (
          pending.map((a) => <ApplicationCard key={a.id} a={a} />)
        )}
      </EditorSection>
      {reviewed.length > 0 && (
        <EditorSection id="reviewed" icon="check" title="Reviewed">
          {reviewed.map((a) => (
            <ApplicationCard key={a.id} a={a} />
          ))}
        </EditorSection>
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
