import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { NewClaimLink } from "@/components/admin/NewClaimLink";
import { ReviewForm } from "@/components/admin/ReviewForm";
import { displayEmail, isPlaceholderEmail } from "@/lib/claims/placeholder";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getAllOwners, getOwnerClaims, type AdminUser } from "@/lib/admin/queries";
import { getApplicationsForAdmin, type ApplicationWithApplicant } from "@/lib/venues/queries";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";
import { Icon } from "@/components/layout/Icon";

export const metadata: Metadata = { title: "Court owners · Admin" };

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
            <a href={`tel:${a.contact_number}`} className="inline-flex min-h-11 items-center text-primary hover:underline">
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
              <a href={a.documentUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-primary hover:underline">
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
      {a.status === "pending" && <ReviewForm id={a.id} business={a.business_name} />}
    </Card>
  );
}

function OwnerRow({ o, claim }: { o: AdminUser; claim?: { active: boolean } }) {
  const tone = o.is_suspended ? "error" : claim ? "warning" : "success";
  const label = o.is_suspended ? "Suspended" : claim ? "Invited" : "Active";
  // The Users search matches name, email or mobile; a placeholder address is none of those.
  const find = isPlaceholderEmail(o.email) ? o.mobile_number || o.full_name || "" : (o.email ?? "");
  return (
    <li className="space-y-3 rounded-xl border border-border px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/admin/users?q=${encodeURIComponent(find)}`} className="group flex min-h-11 min-w-0 flex-col justify-center">
          <span className="break-words font-semibold text-primary group-hover:underline">{o.full_name || displayEmail(o.email)}</span>
          <span className="break-all text-sm text-muted">{displayEmail(o.email)}</span>
        </Link>
        <div className="flex items-center gap-3 text-sm text-muted">
          <span>
            {o.venue_count} {Number(o.venue_count) === 1 ? "venue" : "venues"}
          </span>
          <Badge tone={tone}>{label}</Badge>
        </div>
      </div>
      {!o.is_suspended && (
        <div className="flex flex-wrap items-start gap-2">
          {o.mobile_number && (
            <LinkButton external href={`tel:${o.mobile_number}`} variant="secondary">
              Call {o.mobile_number}
            </LinkButton>
          )}
          <LinkButton href={`/admin/venues/new?owner=${o.id}`} variant="secondary">
            Add venue
          </LinkButton>
          {claim && <NewClaimLink userId={o.id} replaces={claim.active} />}
        </div>
      )}
    </li>
  );
}

async function AdminApplicationsPageContent({ searchParams }: PageProps<"/admin/applications">) {
  const { reviewed: done } = await searchParams;
  await requireRole("admin", "/admin/applications");
  const apps = await getApplicationsForAdmin();
  const pending = apps.filter((a) => a.status === "pending");
  const reviewed = apps.filter((a) => a.status !== "pending");
  const owners = await getAllOwners();
  const claims = await getOwnerClaims(owners.map((o) => o.id));
  const invited = owners.filter((o) => claims.has(o.id) && !o.is_suspended);
  const suspended = owners.filter((o) => o.is_suspended);
  const active = owners.filter((o) => !claims.has(o.id) && !o.is_suspended);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Court owners"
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
      {apps.length >= 200 && <p className="text-sm text-muted">Showing the first 200 applications.</p>}
      {owners.length >= 200 && <p className="text-sm text-muted">Showing the newest 200 court owners. Find older ones under Users.</p>}
      <EditorSection id="pending" icon="clock" title={`Waiting for review (${pending.length})`}>
        {pending.length === 0 ? (
          <p className="text-sm text-muted">No pending applications.</p>
        ) : (
          pending.map((a) => <ApplicationCard key={a.id} a={a} />)
        )}
      </EditorSection>
      <EditorSection id="owners" icon="user" title={`Court owners (${owners.length})`}>
        {owners.length === 0 ? (
          <p className="text-sm text-muted">No court owners yet.</p>
        ) : (
          <div className="space-y-5">
            {[
              { title: "Active", list: active },
              { title: "Invited, not yet claimed", list: invited },
              { title: "Suspended", list: suspended },
            ]
              .filter((g) => g.list.length > 0)
              .map((g) => (
                <div key={g.title} className="space-y-2">
                  <h3 className="text-sm font-semibold text-muted">
                    {g.title} ({g.list.length})
                  </h3>
                  <ul className="space-y-2">
                    {g.list.map((o) => (
                      <OwnerRow key={o.id} o={o} claim={claims.get(o.id)} />
                    ))}
                  </ul>
                </div>
              ))}
          </div>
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
