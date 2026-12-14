import { Icon, type IconName } from "@/components/layout/Icon";
import { NavLink } from "@/components/layout/NavLink";

interface Item {
  href: string;
  label: string;
  icon: IconName;
  exact?: boolean;
  also?: string[];
}

const GROUPS: Array<{ title: string | null; items: Item[] }> = [
  { title: null, items: [{ href: "/admin", label: "Dashboard", icon: "home", exact: true }] },
  {
    title: "Manage",
    items: [
      { href: "/admin/applications", label: "Court Owners", icon: "users", also: ["/admin/owners"] },
      { href: "/admin/venues", label: "Courts", icon: "court" },
      { href: "/admin/bookings", label: "Bookings", icon: "calendar" },
      { href: "/admin/users", label: "Users", icon: "user" },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/admin/reviews", label: "Reviews", icon: "star" },
      { href: "/admin/stats", label: "Reports", icon: "chart" },
    ],
  },
  { title: "System", items: [{ href: "/settings", label: "Settings", icon: "settings" }] },
];

const active = "bg-primary text-on-primary shadow-sm";
const inactive = "text-on-primary/80 hover:bg-on-primary/10 hover:text-on-primary";

/** Grouped links in the desktop sidebar. */
export function AdminSidebarNav() {
  return (
    <nav aria-label="Admin" className="space-y-5 [@media(max-height:720px)]:space-y-2">
      {GROUPS.map((group) => (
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
export function AdminMobileNav() {
  return (
    <nav aria-label="Admin" className="overflow-x-auto px-3 pb-2">
      <ul className="flex gap-1">
        {GROUPS.flatMap((g) => g.items).map((item) => (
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
