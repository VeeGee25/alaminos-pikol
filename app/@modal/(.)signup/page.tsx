import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthModal } from "@/components/auth/AuthModal";
import { FormSkeleton } from "@/components/auth/AuthShell";
import { SignupContent } from "@/components/auth/SignupContent";

/** /signup reached by a link: the form over the current page. */
export const metadata: Metadata = { title: "Sign up" };

export default function SignupModal(props: PageProps<"/signup">) {
  return (
    <Suspense fallback={null}>
      <AuthModal path="/signup" label="Sign up">
        <Suspense fallback={<FormSkeleton />}>
          <SignupContent searchParams={props.searchParams} />
        </Suspense>
      </AuthModal>
    </Suspense>
  );
}
