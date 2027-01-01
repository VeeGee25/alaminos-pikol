import { Icon, type IconName } from "./Icon";
import { NavLink } from "./NavLink";

export function Tab({ href, label, icon, badge = 0, also }: { href: string; label: string; icon: IconName; badge?: number; also?: readonly string[] }) {
  return (
    <NavLink
      href={href}
      also={also}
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
      <span className="whitespace-nowrap">{label}</span>
      {badge > 0 && <span className="sr-only">, {badge} to pay</span>}
    </NavLink>
  );
}
