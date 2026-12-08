import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthShell, Divider, FormSkeleton } from "@/components/auth/AuthShell";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { SignupForm } from "@/components/auth/SignupForm";
import { safeNextPath } from "@/lib/validators/auth";

export const metadata: Metadata = { title: "Sign up" };

async function SignupContent({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const sp = await searchParams;
  const next = safeNextPath(typeof sp.next === "string" ? sp.next : null);
  const loginHref = next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;
  return (
    <AuthShell
      title="Create your account"
      subtitle="You need an account to book courts. Browsing is free."
      footer={
        <>
          Already have an account?{" "}
          <Link href={loginHref} className="font-semibold text-primary underline-offset-2 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <OAuthButtons next={next} />
      <Divider label="or with email" />
      <SignupForm next={next} />
    </AuthShell>
  );
}

export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <SignupContent searchParams={props.searchParams} />
    </Suspense>
  );
}
