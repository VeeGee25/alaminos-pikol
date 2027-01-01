import { Suspense } from "react";
import { getSessionProfile } from "@/lib/auth/guards";
import { getBookingsToPay } from "@/lib/bookings/queries";
import { MAIN_NAV } from "@/lib/config";
import { LoginTab } from "./LoginTab";
import { Tab } from "./MobileTab";

const ACCOUNT = { href: "/settings", label: "Account", icon: "user" } as const;

/** "Log in" for visitors, so the tab says what it will open. */
async function AccountTab() {
  const session = await getSessionProfile();
  return session ? <Tab {...ACCOUNT} /> : <LoginTab />;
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
              // The venue list and venue pages are part of finding a court.
              <Tab {...item} also={item.href === "/search" ? ["/venues"] : undefined} />
            )}
          </li>
        ))}
        <li>
          {/* Most first loads are visitors, so the placeholder says "Log in". */}
          <Suspense fallback={<Tab href="/login" label="Log in" icon="user" />}>
            <AccountTab />
          </Suspense>
        </li>
      </ul>
    </nav>
  );
}
