import { HEADER_NAV } from "@/lib/config";
import { NavLink } from "./NavLink";

export { isActivePath } from "./ActiveLink";

/** Desktop header navigation. */
export function NavLinks() {
  return (
    <nav aria-label="Main" className="hidden md:block">
      <ul className="flex items-center gap-1">
        {HEADER_NAV.map((item) => (
          <li key={item.href}>
            <NavLink
              href={item.href}
              className="inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors"
              activeClassName="bg-primary-light text-primary"
              inactiveClassName="text-muted hover:bg-primary-light/60 hover:text-text"
            >
              {item.label}
            </NavLink>
          </li>
        ))}
        {/* Owners' way in; too wide for the header below lg. */}
        <li className="hidden lg:block">
          <NavLink
            href="/owner/apply"
            className="inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium transition-colors"
            activeClassName="bg-primary-light text-primary"
            inactiveClassName="text-muted hover:bg-primary-light/60 hover:text-text"
          >
            List your court
          </NavLink>
        </li>
      </ul>
    </nav>
  );
}
