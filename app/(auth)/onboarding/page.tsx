import type { Metadata } from "next";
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
  return (
    <ProfileForm
      mode="onboarding"
      next={next.startsWith("/onboarding") ? "/" : next}
      userId={userId}
      defaults={{
        full_name: profile.full_name ?? "",
        mobile_number: formatPhMobile(profile.mobile_number),
        avatar_url: profile.avatar_url ?? "",
      }}
    />
  );
}

export default function OnboardingPage(props: PageProps<"/onboarding">) {
  return (
    <AuthShell title="Complete your profile" subtitle="We need your name and mobile number before you can book a court.">
      <Suspense fallback={<FormSkeleton />}>
        <OnboardingContent searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
