import Link from "next/link";
import { ChangeEmailForm } from "@/components/profile/ChangeEmailForm";
import { ChangePasswordForm } from "@/components/profile/ChangePasswordForm";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { ScrollToHash } from "@/components/ui/ScrollToHash";
import { ReportProblemButton } from "@/components/reports/ReportProblemButton";
import { ShakeToggle } from "@/components/reports/ShakeToggle";
import { TestSoundButton } from "@/components/booking/TestSoundButton";
import { requireUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { formatPhMobile } from "@/lib/validators/profile";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NotificationSettings } from "@/components/notifications/PushControls";
import { getNotificationPreferences } from "@/lib/notifications/queries";

export async function SettingsContent({ path = "/settings" }: { path?: string }) {
  const { userId, profile } = await requireUser(path);
  const supabase = await createClient();
  // Read from the auth server: the session's claims keep the old email until they refresh.
  const [prefs, { data: auth }] = await Promise.all([getNotificationPreferences(userId), supabase.auth.getUser()]);
  const email = auth.user?.email;
  const owner = path.startsWith("/owner");

  const notifications = (
    <Card id="notifications" className="scroll-mt-20 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-pretty text-sm text-muted">Everything also shows under the bell. Choose how else to reach you.</p>
      </div>
      <NotificationSettings initial={prefs} owner={owner} />
    </Card>
  );
  const account = (
    <Card id="profile" className="scroll-mt-20 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Profile</h2>
        {email && <p className="break-words text-sm text-muted">Signed in as {email}</p>}
      </div>
      <ProfileForm
        mode="settings"
        owner={owner}
        userId={userId}
        defaults={{
          full_name: profile.full_name ?? "",
          mobile_number: formatPhMobile(profile.mobile_number),
          avatar_url: profile.avatar_url ?? "",
        }}
      />
    </Card>
  );

  const sections = [
    ...(owner ? [["booking-alerts", "Booking alerts"], ["notifications", "Notifications"]] : []),
    ["profile", "Profile"],
    ...(owner ? [] : [["notifications", "Notifications"]]),
    ["email-settings", "Email"],
    ["password-settings", "Password"],
    ["report", "Help"],
  ];

  return (
    <div className="space-y-6">
      <ScrollToHash />
      <nav aria-label="Settings sections">
        <ul className="flex flex-wrap gap-2">
          {sections.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-semibold text-primary ring-1 ring-border hover:bg-primary-light"
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {owner && (
        <Card id="booking-alerts" className="scroll-mt-20 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">Booking alerts</h2>
            <p className="text-pretty text-sm text-muted">
              You have 5 minutes to answer a request before it is accepted automatically. Check that you can hear the
              sound, and turn on push below.
            </p>
          </div>
          <TestSoundButton />
          <p className="text-pretty border-t border-border pt-4 text-sm text-muted">
            Hours, rates, payment details and the Google Sheet are set for each venue.{" "}
            <Link href="/owner/venues" className="font-medium text-primary underline underline-offset-2">
              Venues &amp; courts
            </Link>
          </p>
        </Card>
      )}
      {owner && notifications}
      {account}
      {!owner && notifications}
      <Card id="email-settings" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Email</h2>
          <p className="text-pretty text-sm text-muted">
            Used to sign in and to reach you. It changes after you confirm from both your current and new inbox.
          </p>
        </div>
        <ChangeEmailForm pendingEmail={auth.user?.new_email} />
      </Card>
      <Card id="password-settings" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Password</h2>
          <p className="text-sm text-muted">Changing it signs you out on your other devices.</p>
        </div>
        <ChangePasswordForm />
      </Card>
      <Card id="report" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Help</h2>
          <p className="text-sm text-muted">Something not working? Tell us about it.</p>
        </div>
        <ShakeToggle />
        <ReportProblemButton className={buttonClasses({ variant: "secondary" })} />
      </Card>
      <SignOutButton />
    </div>
  );
}
