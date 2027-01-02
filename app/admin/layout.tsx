import { Suspense } from "react";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { LiveAdminData } from "@/components/admin/LiveAdminData";
import { NavCount } from "@/components/admin/NavCount";
import type { NavGroup, NavItem } from "@/components/dashboard/DashboardNav";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { OwnerTabBar } from "@/components/dashboard/OwnerTabBar";

const count = (of: "applications" | "problems") => (
  <Suspense fallback={null}>
    <NavCount of={of} />
  </Suspense>
);

const DASHBOARD: NavItem = { href: "/admin", label: "Dashboard", icon: "home", exact: true };
const OWNERS: NavItem = {
  href: "/admin/applications",
  label: "Court owners",
  icon: "users",
  also: ["/admin/owners"],
  badge: count("applications"),
};
const VENUES: NavItem = { href: "/admin/venues", label: "Venues", icon: "court" };
const BOOKINGS: NavItem = { href: "/admin/bookings", label: "Bookings", icon: "calendar" };
const USERS: NavItem = { href: "/admin/users", label: "Users", icon: "user" };
const REVIEWS: NavItem = { href: "/admin/reviews", label: "Reviews", icon: "star" };
const PROBLEMS: NavItem = { href: "/admin/problems", label: "Problems", icon: "chat", badge: count("problems") };
const REPORTS: NavItem = { href: "/admin/stats", label: "Reports", icon: "chart" };
const SETTINGS: NavItem = { href: "/admin/settings", label: "Settings", icon: "settings" };

const NAV: NavGroup[] = [
  { title: null, items: [DASHBOARD] },
  { title: "Manage", items: [OWNERS, VENUES, BOOKINGS, USERS] },
  { title: "Operations", items: [REVIEWS, PROBLEMS, REPORTS] },
  { title: "System", items: [SETTINGS] },
];

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <DashboardShell
      role="admin"
      label="Admin"
      home="/admin"
      groups={NAV}
      search={
        <Suspense fallback={null}>
          <AdminSearch />
        </Suspense>
      }
      tabBar={
        // It reads the address, which dynamic pages only know at request time.
        <Suspense fallback={null}>
          <OwnerTabBar
            label="Admin"
            main={[DASHBOARD, { ...OWNERS, label: "Owners" }, BOOKINGS, USERS]}
            more={[VENUES, REVIEWS, PROBLEMS, REPORTS, SETTINGS]}
            moreBadge={count("problems")}
          />
        </Suspense>
      }
    >
      <LiveAdminData />
      {children}
    </DashboardShell>
  );
}
