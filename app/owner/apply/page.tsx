import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ApplicationForm } from "@/components/owner/ApplicationForm";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { requireCompletedProfile } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { getMyLatestApplication } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Apply as an owner" };

async function ApplyContent() {
  const { userId, profile } = await requireCompletedProfile("/owner/apply");
  if (profile.role === "owner" || profile.role === "admin") {
    return (
      <Card className="space-y-3">
        <p className="font-medium">You have owner access.</p>
        <p className="text-sm text-muted">Add your venue, courts, hours and rates from the owner dashboard.</p>
        <Link href="/owner" className={buttonClasses()}>
          Go to owner dashboard
        </Link>
      </Card>
    );
  }

  const latest = await getMyLatestApplication(userId);
  if (latest?.status === "pending") {
    return (
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge tone="warning">Under review</Badge>
          <span className="text-xs text-muted">Sent {formatManila(latest.created_at, "MMM d, yyyy")}</span>
        </div>
        <p className="font-medium">{latest.business_name}</p>
        <p className="text-sm text-muted">
          An admin is reviewing your application. You&apos;ll get owner access as soon as it&apos;s approved. Check back
          here anytime.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {latest?.status === "rejected" && (
        <Alert tone="warning">
          <p className="font-medium">Your last application wasn&apos;t approved.</p>
          {latest.admin_note && <p className="mt-1">Reason: {latest.admin_note}</p>}
          <p className="mt-1">You can fix the details and apply again.</p>
        </Alert>
      )}
      <Card>
        <ApplicationForm userId={userId} defaults={{ contact_number: profile.mobile_number ?? "" }} />
      </Card>
    </div>
  );
}

export default function OwnerApplyPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">List your courts</h1>
        <p className="mt-1 text-sm text-muted">
          Tell us about your venue. Once an admin approves you, you can add courts, set hours and rates, and start
          taking bookings.
        </p>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <ApplyContent />
      </Suspense>
    </div>
  );
}
