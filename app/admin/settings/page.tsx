import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { PageHeader } from "@/components/owner/PageHeader";
import { SettingsContent } from "@/components/profile/SettingsContent";

export const metadata: Metadata = { title: "Settings · Admin" };

export default function AdminSettingsPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <PageHeader title="Settings" />
      <Suspense fallback={<PageSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
