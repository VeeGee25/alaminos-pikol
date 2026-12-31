import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AUTH_ERRORS } from "@/components/auth/AuthMessages";
import { AuthShell, FormSkeleton } from "@/components/auth/AuthShell";
import { Alert } from "@/components/ui/Alert";
import { safeNextPath } from "@/lib/validators/auth";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const metadata: Metadata = { title: "Forgot password" };

async function ResetForm({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const { error, next } = await searchParams;
  return (
    <>
      {error === "link_expired" && <Alert tone="error">{AUTH_ERRORS.link_expired}</Alert>}
      <ForgotPasswordForm next={safeNextPath(typeof next === "string" ? next : null)} />
    </>
  );
}

async function BackToLogin({ searchParams }: { searchParams: PageProps<"/forgot-password">["searchParams"] }) {
  const { next } = await searchParams;
  const to = safeNextPath(typeof next === "string" ? next : null);
  return <LoginLink href={to === "/" ? "/login" : `/login?next=${encodeURIComponent(to)}`} />;
}

function LoginLink({ href }: { href: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline">
      Back to log in
    </Link>
  );
}

export default function ForgotPasswordPage(props: PageProps<"/forgot-password">) {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link."
      footer={
        <Suspense fallback={<LoginLink href="/login" />}>
          <BackToLogin searchParams={props.searchParams} />
        </Suspense>
      }
    >
      <Suspense fallback={<FormSkeleton />}>
        <ResetForm searchParams={props.searchParams} />
      </Suspense>
    </AuthShell>
  );
}
