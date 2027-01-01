"use client";

import Link from "next/link";
import { unstable_rethrow, usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/auth/actions";
import { forgetPushOnThisDevice } from "@/lib/notifications/push-client";
import { openProblemReport } from "@/lib/reports/client";
import { Avatar } from "@/components/ui/Avatar";
import { Icon, type IconName } from "./Icon";

interface Props {
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  role: "player" | "owner" | "admin";
}

/** Signed-in account menu (a <details> disclosure, works without JS). */
export function AccountDropdown({ name, email, avatarUrl, role }: Props) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  const [signOutFailed, setSignOutFailed] = useState(false);

  /** Sign out, and stop push on this browser first. */
  async function signOutHere() {
    setSignOutFailed(false);
    if (!navigator.onLine) return setSignOutFailed(true);
    await forgetPushOnThisDevice();
    try {
      await signOut();
    } catch (e) {
      unstable_rethrow(e); // the redirect home
      setSignOutFailed(true);
    }
  }

  // Close after navigating or when clicking outside / pressing Escape.
  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [pathname]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.removeAttribute("open");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && ref.current?.open) {
        ref.current.removeAttribute("open");
        ref.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // Owners stay inside their dashboard.
  const base = /^\/owner(\/|$)/.test(pathname) ? "/owner" : "";
  const links: Array<{ href: string; label: string; icon: IconName }> = [
    { href: "/bookings", label: "My bookings", icon: "calendar" },
    { href: `${base}/notifications`, label: "Notifications", icon: "bell" },
    { href: `${base}/settings`, label: "Settings", icon: "settings" },
  ];
  if (role === "owner" || role === "admin") links.push({ href: "/owner", label: "Owner dashboard", icon: "store" });
  if (role === "admin") links.push({ href: "/admin", label: "Admin", icon: "shield" });

  return (
    <details ref={ref} className="relative">
      <summary
        className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center gap-2 rounded-xl px-1 [&::-webkit-details-marker]:hidden"
        aria-label="Account menu"
      >
        <Avatar src={avatarUrl} name={name ?? email} size="sm" />
        <span className="hidden max-w-36 truncate text-sm font-medium md:inline">{name ?? email}</span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-border bg-surface p-2 shadow-lg">
        <div className="border-b border-border px-3 pb-2 pt-1">
          <p className="truncate text-sm font-semibold">{name ?? "Your account"}</p>
          {email && <p className="truncate text-xs text-muted">{email}</p>}
        </div>
        <ul className="py-1">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm hover:bg-primary-light">
                <Icon name={l.icon} />
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm hover:bg-primary-light"
              onClick={() => {
                ref.current?.removeAttribute("open");
                openProblemReport();
              }}
            >
              <Icon name="chat" />
              Report a problem
            </button>
          </li>
        </ul>
        <form action={signOutHere} className="border-t border-border pt-1">
          <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-sm hover:bg-primary-light">
            <Icon name="logout" />
            Sign out
          </button>
          {signOutFailed && (
            <p role="alert" className="px-3 pb-1 text-sm font-medium text-error">
              Couldn&apos;t sign out. Check your connection and try again.
            </p>
          )}
        </form>
      </div>
    </details>
  );
}
