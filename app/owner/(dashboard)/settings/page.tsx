import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { SettingsContent } from "@/components/profile/SettingsContent";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<PageSkeleton />}>
        <SettingsContent path="/owner/settings" />
      </Suspense>
    </div>
  );
}
