import type { NavGroup } from "@/components/dashboard/DashboardNav";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

const NAV: NavGroup[] = [
  { title: null, items: [{ href: "/owner", label: "Dashboard", icon: "home", exact: true }] },
  {
    title: "Schedule",
    items: [
      { href: "/owner/calendar", label: "Calendar", icon: "clock" },
      { href: "/owner/bookings", label: "Bookings", icon: "calendar" },
      { href: "/owner/closures", label: "Closures", icon: "x" },
      { href: "/owner/open-play", label: "Open Play", icon: "users" },
    ],
  },
  {
    title: "Manage",
    items: [
      { href: "/owner/venues", label: "Venues & courts", icon: "court", also: ["/owner/courts"] },
      { href: "/owner/payments", label: "Payments", icon: "wallet" },
      { href: "/owner/sales", label: "Sales", icon: "chart" },
      { href: "/owner/reviews", label: "Reviews", icon: "star" },
    ],
  },
  { title: "System", items: [{ href: "/settings", label: "Settings", icon: "settings" }] },
];

/** Every /owner page except /owner/apply requires the owner (or admin) role. */
export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell role="owner" label="Owner" home="/owner" groups={NAV}>
      {children}
    </DashboardShell>
  );
}
