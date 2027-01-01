import { Suspense } from "react";
import { OwnerRequestAlert } from "@/components/booking/OwnerRequestAlert";
import { OwnerTabBar } from "@/components/dashboard/OwnerTabBar";
import type { NavGroup } from "@/components/dashboard/DashboardNav";
import { DashboardShell } from "@/components/dashboard/DashboardShell";

const NAV: NavGroup[] = [
  { title: null, items: [{ href: "/owner", label: "Dashboard", icon: "home", exact: true }] },
  {
    title: "Schedule",
    items: [
      { href: "/owner/calendar", label: "Calendar", icon: "clock" },
      { href: "/owner/bookings", label: "Bookings", icon: "calendar" },
      { href: "/owner/closures", label: "Closures", icon: "ban" },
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
  { title: "System", items: [{ href: "/owner/settings", label: "Settings", icon: "settings" }] },
];

const ITEMS = NAV.flatMap((g) => g.items);
const pick = (href: string, label?: string) => {
  const item = ITEMS.find((i) => i.href === href)!;
  return label ? { ...item, label } : item;
};
/** The four pages an owner opens every day, on the phone's bottom bar. */
const TABS = [pick("/owner", "Home"), pick("/owner/bookings"), pick("/owner/calendar"), pick("/owner/payments")];
const MORE = ITEMS.filter((i) => !TABS.some((t) => t.href === i.href));

/** Every /owner page except /owner/apply requires the owner (or admin) role. */
export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardShell
      role="owner"
      label="Owner"
      home="/owner"
      groups={NAV}
      alert={
        <Suspense fallback={null}>
          <OwnerRequestAlert />
        </Suspense>
      }
      tabBar={
        // Reads the address, which is only known at request time.
        <Suspense fallback={null}>
          <OwnerTabBar label="Owner" main={TABS} more={MORE} />
        </Suspense>
      }
    >
      {children}
    </DashboardShell>
  );
}
