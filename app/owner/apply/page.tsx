import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ClearDraft } from "@/components/owner/ApplicationDraft";
import { ApplicationForm } from "@/components/owner/ApplicationForm";
import { AskAdmin } from "@/components/owner/AskAdmin";
import { ViewProof } from "@/components/owner/ProofDocument";
import { ApplyInfo } from "@/components/owner/ApplyInfo";
import { WithdrawApplication } from "@/components/owner/WithdrawApplication";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { FocusHeading } from "@/components/ui/FocusHeading";
import { LinkButton } from "@/components/ui/Button";
import { getSessionProfile, requireCompletedProfile } from "@/lib/auth/guards";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";
import { getMyLatestApplication } from "@/lib/venues/queries";

export const metadata: Metadata = { title: "Apply as an owner" };

async function ApplyContent({ searchParams }: { searchParams: PageProps<"/owner/apply">["searchParams"] }) {
  const { sent, edit, step } = await searchParams;

  // Visitors can read what it takes before making an account.
  if (!(await getSessionProfile())) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <LinkButton href="/signup?next=/owner/apply" size="lg" className="w-full">
            Create an account to apply
          </LinkButton>
          <LinkButton href="/login?next=/owner/apply" variant="ghost" className="w-full">
            I already have an account
          </LinkButton>
        </div>
        <ApplyInfo />
      </div>
    );
  }

  const { userId, profile } = await requireCompletedProfile("/owner/apply");
  if (profile.role === "owner" || profile.role === "admin") {
    return (
      <Card className="space-y-3">
        <p className="font-medium">You have owner access.</p>
        <p className="text-sm text-muted">Add your venue, courts, hours and rates from the owner dashboard.</p>
        <LinkButton href="/owner">
          Go to owner dashboard
        </LinkButton>
      </Card>
    );
  }

  const latest = await getMyLatestApplication(userId);
  const previous = latest && {
    business_name: latest.business_name,
    contact_number: formatPhMobile(latest.contact_number),
    venue_address: latest.venue_address,
    document_path: latest.document_path,
  };

  if (latest?.status === "pending") {
    if (edit) {
      return (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold">Edit your application</h2>
          <ApplicationForm userId={userId} defaults={previous!} editing />
          <LinkButton href="/owner/apply" variant="ghost" className="w-full">
            Cancel
          </LinkButton>
        </Card>
      );
    }
    return (
      <Card className="space-y-4">
        <ClearDraft userId={userId} />
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge tone="warning">Under review</Badge>
            <span className="text-xs text-muted">Sent {formatManila(latest.created_at, "MMM d, yyyy")}</span>
          </div>
          <FocusHeading focus={Boolean(sent)}>
            {sent === "changes" ? "Changes saved" : sent ? "Application sent" : "Waiting for review"}
          </FocusHeading>
          <p className="text-sm text-muted">
            An admin is reviewing your application. We&apos;ll send you a notification when it&apos;s approved or if
            something needs fixing.
          </p>
        </div>
        <dl className="space-y-2 text-sm">
          {[
            ["Venue", latest.business_name],
            ["Mobile number", formatPhMobile(latest.contact_number)],
            ["Address", latest.venue_address],
            [
              "Proof of business",
              latest.document_path ? (
                <span key="file" className="flex flex-wrap items-center gap-x-3">
                  Uploaded <ViewProof path={latest.document_path} />
                </span>
              ) : (
                "Not added"
              ),
            ],
          ].map(([term, value]) => (
            <div key={String(term)}>
              <dt className="text-muted">{term}</dt>
              <dd className="font-medium break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/owner/apply?edit=1" variant="secondary">
            Edit
          </LinkButton>
          <WithdrawApplication />
        </div>
        <AskAdmin />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {sent === "withdrawn" && (
        <Card>
          <FocusHeading>Application withdrawn</FocusHeading>
          <p className="mt-1 text-sm text-muted">Nothing is waiting for review. Apply again below whenever you like.</p>
        </Card>
      )}
      {step === "2" && <h2 className="text-lg font-bold">Step 2 of 2: your venue</h2>}
      {latest?.status === "rejected" && (
        <Alert tone="warning">
          <p className="font-medium">Your last application wasn&apos;t approved.</p>
          {latest.admin_note && <p className="mt-1">Reason: {latest.admin_note}</p>}
          <p className="mt-1">Fix the details below and apply again.</p>
        </Alert>
      )}
      <Card>
        <ApplicationForm
          userId={userId}
          defaults={previous ?? { contact_number: formatPhMobile(profile.mobile_number) }}
        />
      </Card>
      <p className="text-sm text-muted">
        Listing is free. An admin reviews your application, then you add courts, hours and rates.{" "}
        <Link href="/terms" className="py-3.5 font-semibold text-primary underline underline-offset-2">
          Terms
        </Link>
      </p>
      <AskAdmin />
    </div>
  );
}

export default function OwnerApplyPage(props: PageProps<"/owner/apply">) {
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
        <ApplyContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
