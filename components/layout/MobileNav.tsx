import { Suspense } from "react";
import { getSessionProfile } from "@/lib/auth/guards";
import { MAIN_NAV } from "@/lib/config";
import { Icon, type IconName } from "./Icon";
import { NavLink } from "./NavLink";

function Tab({ href, label, icon }: { href: string; label: string; icon: IconName }) {
  return (
    <NavLink
      href={href}
      className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium"
      activeClassName="text-primary"
      inactiveClassName="text-muted"
    >
      <Icon name={icon} className="h-6 w-6" />
      <span>{label}</span>
    </NavLink>
  );
}

const ACCOUNT = { href: "/settings", label: "Account", icon: "user" } as const;

/** "Log in" for visitors, so the tab says what it will open. */
async function AccountTab() {
  const session = await getSessionProfile();
  return <Tab {...(session ? ACCOUNT : { ...ACCOUNT, href: "/login", label: "Log in" })} />;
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
            <Tab {...item} />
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
