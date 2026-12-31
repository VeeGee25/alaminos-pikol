import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { NavLink } from "@/components/layout/NavLink";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
  also?: string[];
  /** A count of what is waiting there. */
  badge?: ReactNode;
}

export interface NavGroup {
  title: string | null;
  items: NavItem[];
}

interface NavProps {
  label: string;
  groups: NavGroup[];
}

const active = "bg-primary text-on-primary shadow-sm";
const inactive = "text-on-primary/80 hover:bg-on-primary/10 hover:text-on-primary";

/** Grouped links in the desktop sidebar. */
export function SidebarNav({ label, groups }: NavProps) {
  return (
    <nav aria-label={label} className="space-y-5 [@media(max-height:720px)]:space-y-2">
      {groups.map((group) => (
        <div key={group.title ?? "top"}>
          {group.title && (
            <p className="mb-1 px-4 text-xs font-semibold uppercase tracking-wide text-on-primary/60">{group.title}</p>
          )}
          <ul className="space-y-1 [@media(max-height:720px)]:space-y-0">
            {group.items.map((item) => (
              <li key={item.href}>
                <NavLink
                  href={item.href}
                  exact={item.exact}
                  also={item.also}
                  className="flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm font-medium transition-colors [@media(max-height:720px)]:min-h-9"
                  activeClassName={active}
                  inactiveClassName={inactive}
                >
                  <Icon name={item.icon} />
                  {item.label}
                  {item.badge && <span className="ml-auto">{item.badge}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The same links as one scrolling row, for phones and small tablets. */
export function MobileDashboardNav({ label, groups }: NavProps) {
  return (
    <nav aria-label={label} className="overflow-x-auto px-4 pb-2">
      <ul className="flex gap-1">
        {groups.flatMap((g) => g.items).map((item) => (
          <li key={item.href}>
            <NavLink
              href={item.href}
              exact={item.exact}
              also={item.also}
              className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium"
              activeClassName={active}
              inactiveClassName={inactive}
            >
              <Icon name={item.icon} className="h-4 w-4" />
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
