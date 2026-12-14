import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BookingTrend } from "@/components/dashboard/BookingTrend";
import { MoreLink, PanelHeader, QuickActions, Stat, WeekToggle } from "@/components/dashboard/DashboardBits";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { getAdminDashboard, type Activity } from "@/lib/admin/dashboard";
import { getAdminOverview } from "@/lib/admin/queries";
import { weekChange } from "@/lib/admin/trend";
import { requireRole } from "@/lib/auth/guards";
import { effectiveStatus, statusLabel, statusTone } from "@/lib/bookings/status";
import { cn } from "@/lib/cn";
import { APP_NAME } from "@/lib/config";
import { formatManila, manilaDateString } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard · Admin" };

const TABS: Array<{ href: string; label: string; icon: IconName | null }> = [
  { href: "/admin", label: "Overview", icon: null },
  { href: "/admin/bookings", label: "Bookings", icon: "calendar" },
  { href: "/admin/venues", label: "Courts", icon: "court" },
  { href: "/admin/applications", label: "Court Owners", icon: "users" },
  { href: "/admin/users", label: "Users", icon: "user" },
  { href: "/admin/reviews", label: "Reviews", icon: "star" },
  { href: "/admin/stats", label: "Reports", icon: "chart" },
];

const ACTIVITY_ICON: Record<Activity["kind"], IconName> = { booking: "calendar", user: "user", review: "star" };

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

function when(at: string): string {
  const today = manilaDateString(new Date()) === manilaDateString(at);
  return today ? `Today, ${formatManila(at, "h:mm a")}` : formatManila(at, "MMM d, h:mm a");
}

async function AdminDashboardContent({ searchParams }: PageProps<"/admin">) {
  await requireRole("admin", "/admin");
  const { week } = await searchParams;
  const last = week === "last";
  const [o, d] = await Promise.all([getAdminOverview(), getAdminDashboard()]);
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const change = weekChange(sum(d.thisWeek), sum(d.lastWeek));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-primary-deep">Dashboard</h1>
        <p className="text-muted">Monitor bookings, users, and court activity in {APP_NAME}.</p>
      </div>

      <nav aria-label="Dashboard sections" className="overflow-x-auto border-b border-border pb-3">
        <ul className="flex gap-2">
          {TABS.map((t) => (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={t.icon ? undefined : "page"}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-semibold",
                  t.icon ? "hover:bg-primary-light/60" : "bg-primary px-8 text-on-primary",
                )}
              >
                {t.icon && <Icon name={t.icon} />}
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
          label="Active Courts"
          value={d.activeCourts}
          note={`Across ${o.liveVenues} live ${o.liveVenues === 1 ? "venue" : "venues"}`}
        />
        <Stat
          href="/admin/applications"
          icon="store"
          label="Pending Applications"
          value={o.pendingApplications}
          note={o.pendingApplications ? "Needs attention" : "Nothing waiting"}
          noteClassName={o.pendingApplications ? "text-pending" : "text-muted"}
          attention={o.pendingApplications > 0}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
        <Card>
          <PanelHeader title="Booking Trend">
            <WeekToggle base="/admin" last={last} />
          </PanelHeader>
          <BookingTrend values={last ? d.lastWeek : d.thisWeek} />
        </Card>

        <Card>
          <PanelHeader title="Recent Activity">
            <MoreLink href="/admin/bookings">View All</MoreLink>
          </PanelHeader>
          {d.activity.length === 0 ? (
            <p className="text-sm text-muted">Nothing has happened yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {d.activity.map((a) => {
                const status = a.status && effectiveStatus(a.status.status, a.status.respondBy);
                return (
                  <li key={`${a.kind}-${a.id}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light/60 text-primary">
                      <Icon name={ACTIVITY_ICON[a.kind]} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{a.title}</p>
                      <p className="truncate text-xs text-muted">
                        {a.detail} · {when(a.at)}
                      </p>
                    </div>
                    {status && <Badge tone={statusTone(status)}>{statusLabel(status, "owner")}</Badge>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[7fr_6fr]">
        <Card>
          <PanelHeader title="Today’s Schedule" icon="calendar">
            <MoreLink href="/admin/bookings?view=today">View Bookings</MoreLink>
          </PanelHeader>
          <dl className="grid grid-cols-2 gap-y-3 sm:grid-cols-4 sm:divide-x sm:divide-border">
            {[
              { label: "Total Bookings", value: d.today.total },
              { label: "Courts in Use", value: d.today.courts },
              { label: "Upcoming", value: d.today.upcoming },
              { label: "Completed", value: d.today.completed },
            ].map((s, i) => (
              <div key={s.label} className={cn("flex flex-col-reverse px-4 py-2", i === 0 && "rounded-xl bg-primary-light/50")}>
                <dt className="text-sm text-muted">{s.label}</dt>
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
