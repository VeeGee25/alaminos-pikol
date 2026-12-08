import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { UpdatePasswordForm } from "@/components/auth/UpdatePasswordForm";

export const metadata: Metadata = { title: "Set a new password" };

// Reached from the recovery email (proxy.ts requires a session here).
export default function UpdatePasswordPage() {
  return (
    <AuthShell title="Set a new password">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
