import { NavLink } from "@/components/layout/NavLink";

const ITEMS = [
  { href: "/owner", label: "Overview", exact: true, also: [] },
  { href: "/owner/calendar", label: "Calendar", exact: false, also: [] },
  { href: "/owner/bookings", label: "Bookings", exact: false, also: [] },
  { href: "/owner/payments", label: "Payments", exact: false, also: [] },
  { href: "/owner/venues", label: "Venues & courts", exact: false, also: ["/owner/courts"] },
  { href: "/owner/closures", label: "Closures", exact: false, also: [] },
  { href: "/owner/open-play", label: "Open Play", exact: false, also: [] },
  { href: "/owner/reviews", label: "Reviews", exact: false, also: [] },
];

export function OwnerNav() {
  return (
    <nav aria-label="Owner" className="-mx-1 mb-6 overflow-x-auto">
      <ul className="flex gap-1 px-1">
        {ITEMS.map((item) => (
          <li key={item.href}>
            <NavLink
              href={item.href}
              exact={item.exact}
              also={item.also}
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
