import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ClaimForm } from "@/components/auth/ClaimForm";
import { AskAdmin } from "@/components/owner/AskAdmin";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { findClaim } from "@/lib/claims/server";
import { createAdminClient } from "@/lib/supabase/admin";

// The URL holds the secret: keep it out of search engines and other sites' referrers.
export const metadata: Metadata = {
  title: "Claim your court owner account",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

async function ClaimContent({ params }: PageProps<"/claim/[token]">) {
  const { token } = await params;
  const service = createAdminClient();
  const claim = service ? await findClaim(service, token) : null;

  return (
    <AuthShell title="Claim your account">
      {claim ? (
        <ClaimForm token={token} name={claim.fullName} />
      ) : (
        <div className="space-y-4">
          <Alert tone="error">
            This link has expired or was already used. If you already set your password, log in. If not, ask the admin
            for a new link.
          </Alert>
          <LinkButton href="/login?next=/owner" size="lg" className="w-full justify-center">
            Log in
          </LinkButton>
          <AskAdmin lead="Need a new link?" />
        </div>
      )}
    </AuthShell>
  );
}

export default function ClaimPage(props: PageProps<"/claim/[token]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ClaimContent {...props} />
    </Suspense>
  );
}
