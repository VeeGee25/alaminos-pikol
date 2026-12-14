import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthModal } from "@/components/auth/AuthModal";
import { FormSkeleton } from "@/components/auth/AuthShell";
import { LoginContent } from "@/components/auth/LoginContent";
import LandingPage from "@/app/(landing)/page";

export const metadata: Metadata = { title: "Log in" };

/** /login opened directly: the home page with the form over it. */
export default function LoginPage(props: PageProps<"/login">) {
  return (
    <>
      <LandingPage />
      <Suspense fallback={null}>
      <AuthModal path="/login" label="Log in" standalone>
        <Suspense fallback={<FormSkeleton />}>
          <LoginContent searchParams={props.searchParams} standalone />
        </Suspense>
      </AuthModal>
    </Suspense>
    </>
  );
}
