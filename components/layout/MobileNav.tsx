import { MAIN_NAV } from "@/lib/config";
import { Icon } from "./Icon";
import { NavLink } from "./NavLink";

const items = [...MAIN_NAV, { href: "/settings", label: "Account", icon: "user" } as const];

/** Fixed bottom tab bar for phones. */
export function MobileNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => (
          <li key={item.href}>
            <NavLink
              href={item.href}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium"
              activeClassName="text-primary"
              inactiveClassName="text-muted"
            >
              <Icon name={item.icon} className="h-6 w-6" />
              <span>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
