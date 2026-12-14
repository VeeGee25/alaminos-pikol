import Link from "next/link";
import { getSessionProfile } from "@/lib/auth/guards";
import { buttonClasses } from "@/components/ui/Button";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { getUnreadCount } from "@/lib/notifications/queries";
import { AccountDropdown } from "./AccountDropdown";

/** Header account area. Reads the session, so render it inside <Suspense>. */
export async function AccountMenu() {
  const session = await getSessionProfile();
  if (!session) {
    return (
      <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-2">
        <Link href="/login" className={buttonClasses({ variant: "ghost", className: "max-sm:px-3" })}>
          Log in
        </Link>
        <Link href="/signup" className={buttonClasses({ className: "max-sm:px-4 max-[359px]:hidden" })}>
          Sign up
        </Link>
      </div>
    );
  }
  const { profile, email, userId } = session;
  const unread = await getUnreadCount(userId);
  return (
    <div className="flex items-center gap-1">
      <NotificationBell userId={userId} initialCount={unread} />
      <AccountDropdown name={profile.full_name} email={email} avatarUrl={profile.avatar_url} role={profile.role} />
    </div>
  );
}

export function AccountMenuSkeleton() {
  return <div aria-hidden="true" className="h-8 w-8 animate-pulse rounded-full bg-border" />;
}
