import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, Divider, FormSkeleton } from "@/components/auth/AuthShell";
import { AUTH_ERRORS } from "@/components/auth/AuthMessages";
import { LoginForm } from "@/components/auth/LoginForm";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { Alert } from "@/components/ui/Alert";
import { APP_NAME } from "@/lib/config";
import { safeNextPath } from "@/lib/validators/auth";

export const metadata: Metadata = { title: "Log in" };

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const errorCode = typeof sp.error === "string" ? sp.error : null;
  const signupHref = next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`;
  return (
    <AuthShell
      title="Log in"
      subtitle={`Welcome back to ${APP_NAME}.`}
      footer={
        <>
          New here?{" "}
          <Link href={signupHref} className="font-semibold text-primary underline-offset-2 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {errorCode && <Alert tone="error">{AUTH_ERRORS[errorCode] ?? "Something went wrong. Please try again."}</Alert>}
      <OAuthButtons next={next} />
      <Divider label="or with email" />
      <LoginForm next={next} />
    </AuthShell>
  );
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
