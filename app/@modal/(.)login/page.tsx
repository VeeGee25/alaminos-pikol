import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthModal } from "@/components/auth/AuthModal";
import { FormSkeleton } from "@/components/auth/AuthShell";
import { LoginContent } from "@/components/auth/LoginContent";

export const metadata: Metadata = { title: "Log in" };

/** /login reached by a link: the form over the current page. */
export default function LoginModal(props: PageProps<"/login">) {
  return (
    <Suspense fallback={null}>
      <AuthModal path="/login" label="Log in">
        <Suspense fallback={<FormSkeleton />}>
          <LoginContent searchParams={props.searchParams} />
        </Suspense>
      </AuthModal>
    </Suspense>
  );
}
