import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/auth/AuthShell";
import { LinkButton } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Email change" };

const STATES = {
  pending: {
    title: "One more step",
    body: "Link accepted. Now open the link we sent to your other email address to finish the change.",
  },
  done: { title: "Email changed", body: "Use your new email the next time you log in." },
  expired: {
    title: "Link not valid",
    body: "That link has expired or was already used. You can request the change again in Settings.",
  },
};

// Reached from /auth/confirm after an email change link, signed in or not.
async function Status({ searchParams }: Pick<PageProps<"/email-change">, "searchParams">) {
  const { status } = await searchParams;
  const { title, body } = STATES[status === "done" || status === "pending" ? status : "expired"];
  return (
    <AuthShell title={title}>
      <p className="text-center text-sm">{body}</p>
      <LinkButton href="/settings#email-settings" fullWidth>
        Go to Settings
      </LinkButton>
    </AuthShell>
  );
}

export default function EmailChangePage(props: PageProps<"/email-change">) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Status searchParams={props.searchParams} />
    </Suspense>
  );
}
