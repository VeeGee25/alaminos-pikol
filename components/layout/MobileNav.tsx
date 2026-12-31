import { Suspense } from "react";
import { getSessionProfile } from "@/lib/auth/guards";
import { getBookingsToPay } from "@/lib/bookings/queries";
import { MAIN_NAV } from "@/lib/config";
import { Icon, type IconName } from "./Icon";
import { NavLink } from "./NavLink";

function Tab({ href, label, icon, badge = 0 }: { href: string; label: string; icon: IconName; badge?: number }) {
  return (
    <NavLink
      href={href}
      className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium"
      activeClassName="text-primary"
      inactiveClassName="text-muted"
    >
      <span className="relative">
        <Icon name={icon} className="h-6 w-6" />
        {badge > 0 && (
          <span aria-hidden="true" className="absolute -right-3 -top-1 min-w-5 rounded-full bg-error px-1 text-center text-xs font-bold leading-5 text-on-primary">
            {badge}
          </span>
        )}
      </span>
      <span>{label}</span>
      {badge > 0 && <span className="sr-only">, {badge} to pay</span>}
    </NavLink>
  );
}

const ACCOUNT = { href: "/settings", label: "Account", icon: "user" } as const;

/** "Log in" for visitors, so the tab says what it will open. */
async function AccountTab() {
  const session = await getSessionProfile();
  return <Tab {...(session ? ACCOUNT : { ...ACCOUNT, href: "/login", label: "Log in" })} />;
}

const BOOKINGS = { href: "/bookings", label: "Bookings", icon: "calendar" } as const;

/** Signed-in players get their bookings in place of the map, which Search links to. */
async function ThirdTab({ visitor }: { visitor: (typeof MAIN_NAV)[number] }) {
  const session = await getSessionProfile();
  if (!session) return <Tab {...visitor} />;
  const owed = await getBookingsToPay(session.userId);
  return <Tab {...BOOKINGS} badge={owed.length} />;
}

/** Fixed bottom tab bar for phones. */
export function MobileNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {MAIN_NAV.map((item) => (
          <li key={item.href}>
            {item.href === "/map" ? (
              <Suspense fallback={<Tab {...item} />}>
                <ThirdTab visitor={item} />
              </Suspense>
            ) : (
              <Tab {...item} />
            )}
          </li>
        ))}
        <li>
          <Suspense fallback={<Tab {...ACCOUNT} />}>
            <AccountTab />
          </Suspense>
        </li>
      </ul>
    </nav>
  );
}
