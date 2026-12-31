import type { Metadata } from "next";
import { Suspense } from "react";
import { ActivityList } from "@/components/admin/ActivityList";
import { BookingTrend } from "@/components/dashboard/BookingTrend";
import { MoreLink, PanelHeader, QuickActions, Stat, WeekToggle } from "@/components/dashboard/DashboardBits";
import { PageSkeleton } from "@/components/auth/RoleGate";
import Link from "next/link";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Card } from "@/components/ui/Card";
import { getAdminDashboard } from "@/lib/admin/dashboard";
import { getAdminOverview } from "@/lib/admin/queries";
import { weekChange } from "@/lib/admin/trend";
import { requireRole } from "@/lib/auth/guards";
import { cn } from "@/lib/cn";
import { APP_NAME } from "@/lib/config";
import { PageHeader } from "@/components/owner/PageHeader";
import { SheetSyncGuide } from "@/components/dashboard/SheetSyncGuide";
import { serviceAccount } from "@/lib/sheets/google";
import { getAdminAttention, type AdminAttention } from "@/lib/admin/attention";
import { manilaDateString, startOfManilaWeek, weekDates } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard · Admin" };

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 80},${34 - (v / max) * 30}`).join(" L");
  return (
    <svg viewBox="0 0 80 36" aria-hidden="true" className="h-9 w-20 shrink-0 self-end max-2xl:hidden">
      <path d={`M${points} L80,36 L0,36 Z`} className="fill-primary-light/70" />
      <path d={`M${points}`} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-leaf" />
    </svg>
  );
}

const WAITING: Array<{ key: keyof AdminAttention; href: string; icon: IconName; one: string; many: string }> = [
  { key: "applications", href: "/admin/applications", icon: "store", one: "owner application to review", many: "owner applications to review" },
  { key: "problems", href: "/admin/problems", icon: "chat", one: "problem report to look at", many: "problem reports to look at" },
  { key: "brokenSheets", href: "/admin/venues?filter=sheet", icon: "layers", one: "Google Sheet failing to sync", many: "Google Sheets failing to sync" },
  { key: "drafts", href: "/admin/venues?filter=unpublished", icon: "court", one: "venue still a draft", many: "venues still drafts" },
];

/** The operator's to-do list: only what is actually waiting. */
function NeedsYou({ attention }: { attention: AdminAttention }) {
  const items = WAITING.filter((w) => attention[w.key] > 0);
  return (
    <Card>
      <PanelHeader title="Needs you" icon="clock" />
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing is waiting for you.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((w) => (
            <li key={w.key}>
              <Link href={w.href} className="flex min-h-14 items-center gap-3 rounded-xl px-2 hover:bg-primary-light">
                <Icon name={w.icon} className="h-5 w-5 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 text-sm">
                  <span className="mr-1 text-lg font-bold tabular-nums">{attention[w.key]}</span>
                  {attention[w.key] === 1 ? w.one : w.many}
                </span>
                <Icon name="arrowRight" className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function AdminDashboardContent({ searchParams }: PageProps<"/admin">) {
  await requireRole("admin", "/admin");
  const { week } = await searchParams;
  const last = week === "last";
  const [o, d, attention] = await Promise.all([getAdminOverview(), getAdminDashboard(), getAdminAttention()]);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  // Compare the same days, so a week that has only started doesn't read as a collapse.
  const days = weekDates(startOfManilaWeek(new Date())).indexOf(manilaDateString(new Date())) + 1;
  const change = weekChange(sum(d.thisWeek), sum(d.lastWeek.slice(0, days)));

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" description={`Monitor bookings, users, and court activity in ${APP_NAME}.`} />

      <NeedsYou attention={attention} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat
          href="/admin/stats"
          icon="calendar"
          label="Bookings This Week"
          value={sum(d.thisWeek)}
          note={change.text}
          noteClassName={change.direction === "up" ? "text-success" : change.direction === "down" ? "text-error" : "text-muted"}
        >
          <Sparkline values={d.thisWeek} />
        </Stat>
        <Stat
          href="/admin/users"
          icon="users"
          label="Total Users"
          value={o.users}
          note={d.newUsers ? `+${d.newUsers} new this week` : "No new users this week"}
          noteClassName={d.newUsers ? "text-success" : "text-muted"}
        />
        <Stat
          href="/admin/venues?filter=live"
          icon="court"
          label="Bookable courts"
          value={d.activeCourts}
          note={`Across ${o.liveVenues} live ${o.liveVenues === 1 ? "venue" : "venues"}`}
        />
      </div>

      <div className="grid gap-4 *:min-w-0 xl:grid-cols-[7fr_6fr]">
        <Card>
          <PanelHeader title="Booking Trend" icon="chart">
            <WeekToggle base="/admin" last={last} />
          </PanelHeader>
          <BookingTrend values={last ? d.lastWeek : d.thisWeek} />
        </Card>

        <Card>
          <PanelHeader title="Recent Activity" icon="bell">
            <MoreLink href="/admin/activity">View All</MoreLink>
          </PanelHeader>
          <ActivityList items={d.activity} />
        </Card>
      </div>

      <div className="grid gap-4 *:min-w-0 xl:grid-cols-[7fr_6fr]">
        <Card>
          <PanelHeader title="Today’s Schedule" icon="calendar">
            <MoreLink href="/admin/bookings?view=today">View Bookings</MoreLink>
          </PanelHeader>
          <dl className="grid grid-cols-2 gap-y-3 sm:grid-cols-[auto_repeat(3,minmax(0,1fr))] sm:divide-x sm:divide-border">
            {[
              { label: "Total Bookings", value: d.today.total },
              { label: "Courts in Use", value: d.today.courts },
              { label: "Upcoming", value: d.today.upcoming },
              { label: "Completed", value: d.today.completed },
            ].map((s, i) => (
              <div key={s.label} className={cn("flex flex-col-reverse px-4 py-2", i === 0 && "rounded-xl bg-primary-light/50")}>
                <dt className="whitespace-nowrap text-sm text-muted">{s.label}</dt>
                <dd className="text-3xl font-bold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <PanelHeader title="Quick Actions" icon="bolt" />
          <QuickActions
            actions={[
              { href: "/admin/venues/new", label: "Add Venue", icon: "plus" },
              { href: "/admin/owners/new", label: "Add Court Owner", icon: "users" },
              { href: "/admin/bookings", label: "View Bookings", icon: "calendar" },
            ]}
          />
        </Card>
      </div>

      <SheetSyncGuide audience="admin" serviceEmail={serviceAccount()?.client_email ?? null} />
    </div>
  );
}

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminDashboardContent {...props} />
    </Suspense>
  );
}
