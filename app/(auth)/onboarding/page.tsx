import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/auth/AuthShell";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { requireUser } from "@/lib/auth/guards";
import { safeNextPath } from "@/lib/validators/auth";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Complete your profile" };

async function OnboardingContent({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const { userId, profile } = await requireUser("/onboarding");
  let destination = next.startsWith("/onboarding") ? "/" : next;
  // So the venue form can say it is the second of the two steps promised here.
  if (destination === "/owner/apply") destination = "/owner/apply?step=2";
  if (profile.profile_completed) redirect(destination);
  return (
    <ProfileForm
      mode="onboarding"
      next={destination}
      userId={userId}
      defaults={{
        full_name: profile.full_name ?? "",
        mobile_number: formatPhMobile(profile.mobile_number),
        avatar_url: profile.avatar_url ?? "",
      }}
    />
  );
}

/** The same step for both, worded for what the person came to do. */
async function Heading({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const { next } = await searchParams;
  const applying = typeof next === "string" && next.startsWith("/owner");
  return (
    <div className="space-y-1 text-center">
      <h1 className="text-2xl font-bold">{applying ? "Your details" : "Complete your profile"}</h1>
      <p className="text-sm text-muted">
        {applying
          ? "Step 1 of 2: your name and mobile number. Your venue comes next."
          : "We need your name and mobile number before you can book a court."}
      </p>
    </div>
  );
}

export default function OnboardingPage(props: PageProps<"/onboarding">) {
  return (
    <AuthShell
      heading={
        <Suspense fallback={<div aria-hidden="true" className="h-14" />}>
          <Heading searchParams={props.searchParams} />
        </Suspense>
      }
    >
      <Suspense fallback={<FormSkeleton />}>
        <OnboardingContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
