import Link from "next/link";
import { Suspense } from "react";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/AdminNav";
import { AdminSearch } from "@/components/admin/AdminSearch";
import { PageSkeleton, RoleGate } from "@/components/auth/RoleGate";
import { AccountMenu, AccountMenuSkeleton } from "@/components/layout/AccountMenu";
import { LogoMark } from "@/components/layout/Logo";
import { APP_NAME } from "@/lib/config";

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

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="admin-theme flex min-h-screen flex-col bg-background lg:flex-row">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-primary-deep lg:flex">
        <div className="px-5 py-5 [@media(max-height:720px)]:py-2">
          <Brand />
        </div>
        <div className="px-3">
          <AdminSidebarNav />
        </div>
        {/* Takes the leftover height, so the art is cropped from the top before anything has to scroll. */}
        <div className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden">
          <SidebarArt />
        </div>
      </aside>

      <div className="bg-primary-deep lg:hidden">
        <div className="px-4 py-2">
          <Brand />
        </div>
        <AdminMobileNav />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 lg:px-8">
          <span className="hidden rounded-xl bg-closed-soft/60 px-4 py-2 text-sm font-medium sm:inline">Admin</span>
          <div className="flex flex-1 justify-end">
            <AdminSearch />
          </div>
          <Suspense fallback={<AccountMenuSkeleton />}>
            <AccountMenu />
          </Suspense>
        </div>
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Suspense fallback={<PageSkeleton />}>
            <RoleGate role="admin" next="/admin">
              {children}
            </RoleGate>
          </Suspense>
        </div>
      </div>
    </div>
  );
}
