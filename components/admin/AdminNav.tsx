import { NavLink } from "@/components/layout/NavLink";

const ITEMS = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/applications", label: "Applications", exact: false },
  { href: "/admin/venues", label: "Venues", exact: false },
  { href: "/admin/users", label: "Users", exact: false },
  { href: "/admin/reviews", label: "Reviews", exact: false },
  { href: "/admin/stats", label: "Stats", exact: false },
];

export function AdminNav() {
  return (
    <nav aria-label="Admin" className="-mx-1 mb-6 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {ITEMS.map((item) => (
          <li key={item.href}>
            <NavLink
              href={item.href}
              exact={item.exact}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors"
              activeClassName="bg-primary text-on-primary"
              inactiveClassName="bg-surface text-muted ring-1 ring-border hover:text-text"
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
