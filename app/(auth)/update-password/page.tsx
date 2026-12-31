import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/auth/AuthShell";
import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";
import { cameFromEmailLink } from "@/lib/auth/recovery";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set your password" };

/** Only for someone who just opened a reset or invite email; others use Settings. */
async function EmailLinkForm() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!cameFromEmailLink(data?.claims.amr)) redirect("/settings");
  return <UpdatePasswordForm />;
}

// proxy.ts requires a session here.
export default function UpdatePasswordPage() {
  return (
    <AuthShell title="Set your password">
      <Suspense fallback={<FormSkeleton />}>
        <EmailLinkForm />
      </Suspense>
    </AuthShell>
  );
}
