import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { NotificationsContent } from "@/components/notifications/NotificationsContent";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage({ searchParams }: PageProps<"/owner/notifications">) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Notifications</h1>
      <Suspense fallback={<PageSkeleton />}>
        <NotificationsContent base="/owner" searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
