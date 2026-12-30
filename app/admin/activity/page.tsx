import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityList } from "@/components/admin/ActivityList";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Icon, type IconName } from "@/components/layout/Icon";
import { PageHeader } from "@/components/owner/PageHeader";
import { Card } from "@/components/ui/Card";
import { getAdminActivity } from "@/lib/admin/activity";
import { requireRole } from "@/lib/auth/guards";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Recent Activity · Admin" };

const PAGE_SIZE = 20;
const arrow = "grid h-11 w-11 place-items-center rounded-xl border border-border bg-surface";

function PageLink({ to, icon, label, enabled }: { to: number; icon: IconName; label: string; enabled: boolean }) {
  if (!enabled) {
    return (
      <span aria-hidden="true" className={cn(arrow, "opacity-40")}>
        <Icon name={icon} />
      </span>
    );
  }
  return (
    <Link href={to > 1 ? `/admin/activity?page=${to}` : "/admin/activity"} aria-label={label} className={cn(arrow, "hover:bg-primary-light")}>
      <Icon name={icon} />
    </Link>
  );
}

async function AdminActivityContent({ searchParams }: PageProps<"/admin/activity">) {
  await requireRole("admin", "/admin/activity");
  const params = await searchParams;
  const { rows, total, page } = await getAdminActivity(Math.max(1, Math.floor(Number(params.page)) || 1), PAGE_SIZE);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Recent Activity"
        description="New bookings, registrations and reviews, newest first."
        back={{ href: "/admin", label: "Dashboard" }}
      />

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-end gap-2">
          <p className="text-sm text-muted tabular-nums">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </p>
          <PageLink to={page - 1} icon="chevronLeft" label="Previous page" enabled={page > 1} />
          <PageLink to={page + 1} icon="chevronRight" label="Next page" enabled={page * PAGE_SIZE < total} />
        </div>
      )}

      <Card>
        <ActivityList items={rows} />
      </Card>
    </div>
  );
}

export default function AdminActivityPage(props: PageProps<"/admin/activity">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminActivityContent {...props} />
    </Suspense>
  );
}
