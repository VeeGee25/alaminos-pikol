import { getSessionProfile } from "@/lib/auth/guards";
import { LinkButton } from "@/components/ui/Button";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { getUnreadCount } from "@/lib/notifications/queries";
import { AccountDropdown } from "./AccountDropdown";

/** Header account area. Reads the session, so render it inside <Suspense>. */
export async function AccountMenu() {
  const session = await getSessionProfile();
  if (!session) {
    return (
      <div className="flex shrink-0 items-center gap-1 whitespace-nowrap sm:gap-2">
        <LinkButton href="/login" variant="ghost" className="max-sm:px-3">
          Log in
        </LinkButton>
        <LinkButton href="/signup" className="max-sm:px-4 max-[359px]:px-3">
          Sign up
        </LinkButton>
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
