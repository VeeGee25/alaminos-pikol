import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin" };

async function AdminPageContent() {
  await requireRole("admin", "/admin");
  const supabase = await createClient();
  const { count } = await supabase
    .from("owner_applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Admin</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/admin/applications" className="block rounded-card border border-border bg-surface p-5 hover:border-primary">
          <p className="font-semibold">Owner applications</p>
          <p className="mt-1 text-sm text-muted">
            {count ? `${count} waiting for review` : "Nothing waiting for review"}
          </p>
        </Link>
        <Link href="/admin/reviews" className="block rounded-card border border-border bg-surface p-5 hover:border-primary">
          <p className="font-semibold">Reviews</p>
          <p className="mt-1 text-sm text-muted">Hide or show player reviews of venues.</p>
        </Link>
        <Card className="bg-background">
          <p className="font-semibold">More tools coming</p>
          <p className="mt-1 text-sm text-muted">Venue and user moderation and stats arrive later.</p>
        </Card>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminPageContent />
    </Suspense>
  );
}
