import { getSessionProfile } from "@/lib/auth/guards";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { getUnreadCount } from "@/lib/notifications/queries";
import { AccountDropdown } from "./AccountDropdown";
import { VisitorLinks } from "./VisitorLinks";

/** Header account area. Reads the session, so render it inside <Suspense>. */
export async function AccountMenu() {
  const session = await getSessionProfile();
  if (!session) return <VisitorLinks />;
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
  return (
    <>
      <div aria-hidden="true" className="h-8 w-8 animate-pulse rounded-full bg-border [@media(scripting:none)]:hidden" />
      {/* Without JavaScript the account area never streams in: offer the plain links. */}
      <noscript>
        <span className="flex gap-3 whitespace-nowrap text-sm font-semibold text-primary">
          <a href="/login" className="inline-flex min-h-11 items-center">
            Log in
          </a>
          <a href="/signup" className="inline-flex min-h-11 items-center">
            Sign up
          </a>
        </span>
      </noscript>
    </>
  );
}
