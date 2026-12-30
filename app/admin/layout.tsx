import { AdminSearch } from "@/components/admin/AdminSearch";
import { LiveAdminData } from "@/components/admin/LiveAdminData";
import type { NavGroup } from "@/components/dashboard/DashboardNav";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

const NAV: NavGroup[] = [
  { title: null, items: [{ href: "/admin", label: "Dashboard", icon: "home", exact: true }] },
  {
    title: "Manage",
    items: [
      { href: "/admin/applications", label: "Court Owners", icon: "users", also: ["/admin/owners"] },
      { href: "/admin/venues", label: "Courts", icon: "court" },
      { href: "/admin/bookings", label: "Bookings", icon: "calendar" },
      { href: "/admin/users", label: "Users", icon: "user" },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/admin/reviews", label: "Reviews", icon: "star" },
      { href: "/admin/problems", label: "Problems", icon: "chat" },
      { href: "/admin/stats", label: "Reports", icon: "chart" },
    ],
  },
  { title: "System", items: [{ href: "/settings", label: "Settings", icon: "settings" }] },
];

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <DashboardShell role="admin" label="Admin" home="/admin" groups={NAV} search={<AdminSearch />}>
      <LiveAdminData />
      {children}
    </DashboardShell>
  );
}
