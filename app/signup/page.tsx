import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthModal } from "@/components/auth/AuthModal";
import { FormSkeleton } from "@/components/auth/AuthShell";
import { SignupContent } from "@/components/auth/SignupContent";
import LandingPage from "@/app/(landing)/page";

export const metadata: Metadata = { title: "Sign up" };

/** /signup opened directly: the home page with the form over it. */
export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <>
      <LandingPage />
      <Suspense fallback={null}>
      <AuthModal path="/signup" label="Sign up" standalone>
        <Suspense fallback={<FormSkeleton />}>
          <SignupContent searchParams={props.searchParams} standalone />
        </Suspense>
      </AuthModal>
    </Suspense>
    </>
  );
}
