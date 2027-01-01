import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PageSkeleton, RoleGate } from "@/components/auth/RoleGate";
import { AccountBanners } from "@/components/layout/AccountBanners";
import { AccountMenu, AccountMenuSkeleton } from "@/components/layout/AccountMenu";
import { LogoMark } from "@/components/layout/Logo";
import { APP_NAME } from "@/lib/config";
import { cn } from "@/lib/cn";
import { MobileDashboardNav, SidebarNav, type NavGroup } from "./DashboardNav";

function Brand() {
  return (
    <Link href="/" className="flex min-h-11 items-center gap-2 text-lg font-bold tracking-tight text-on-primary">
      <LogoMark />
      {APP_NAME}
    </Link>
  );
}

/** Hills at the foot of the sidebar. */
function SidebarArt() {
  return (
    <svg viewBox="0 0 256 140" fill="none" aria-hidden="true" className="pointer-events-none w-full shrink-0">
      <path d="M0 62c40-14 70 0 108 18s92 22 148-2v62H0z" className="fill-primary/60" />
      <path d="M0 100c52-18 96 6 140 14s82-2 116-14v40H0z" className="fill-leaf/50" />
    </svg>
  );
}

/** Sidebar and top bar shared by the admin and owner dashboards. Everything inside requires the role. */
export function DashboardShell({
  role,
  label,
  home,
  groups,
  search,
  alert,
  tabBar,
  children,
}: {
  role: "admin" | "owner";
  label: string;
  home: string;
  groups: NavGroup[];
  search?: ReactNode;
  /** Stays at the top of every page. */
  alert?: ReactNode;
  /** Phone navigation along the bottom, in place of the scrolling row. */
  tabBar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="dashboard-shell relative flex min-h-screen flex-col bg-background lg:flex-row">
      <aside className="on-dark sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-primary-deep lg:flex">
        <div className="px-5 py-5 [@media(max-height:720px)]:py-2">
          <Brand />
        </div>
        <div className="px-3">
          <SidebarNav label={label} groups={groups} />
        </div>
        {/* Takes the leftover height, so the art is cropped from the top before anything has to scroll. */}
        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
          <SidebarArt />
        </div>
      </aside>

      <div className="on-dark bg-primary-deep lg:hidden">
        <div className="px-4 py-2">
          <Brand />
        </div>
        {!tabBar && <MobileDashboardNav label={label} groups={groups} />}
      </div>

      <div className={cn("min-w-0 flex-1", tabBar ? "pb-20 lg:pb-0" : false)}>
        {alert}
        <Suspense fallback={null}>
          <AccountBanners />
        </Suspense>
        {/* With a tab bar, phones put the bell and account in the brand bar so the page starts higher. */}
        <div
          className={cn(
            "flex items-center gap-3 px-4 pt-4 sm:px-6 lg:px-8",
            tabBar ? "account-on-bar max-lg:absolute max-lg:right-3 max-lg:top-2 max-lg:z-40 max-lg:p-0 sm:max-lg:px-0" : false,
          )}
        >
          <span className={cn("hidden text-sm font-semibold text-muted", tabBar ? "lg:block" : "sm:block")}>{label}</span>
          <div className="flex flex-1 justify-end">{search}</div>
          <Suspense fallback={<AccountMenuSkeleton />}>
            <AccountMenu />
          </Suspense>
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<PageSkeleton />}>
            <RoleGate role={role} next={home}>
              {children}
            </RoleGate>
          </Suspense>
        </div>
      </div>
      {tabBar}
    </div>
  );
}
