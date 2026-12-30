import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ChangeEmailForm } from "@/components/profile/ChangeEmailForm";
import { ChangePasswordForm } from "@/components/profile/ChangePasswordForm";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card } from "@/components/ui/Card";
import { buttonClasses } from "@/components/ui/Button";
import { ReportProblemButton } from "@/components/reports/ReportProblemButton";
import { ShakeToggle } from "@/components/reports/ShakeToggle";
import { requireUser } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { formatPhMobile } from "@/lib/validators/profile";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NotificationSettings } from "@/components/notifications/PushControls";
import { getNotificationPreferences } from "@/lib/notifications/queries";

export const metadata: Metadata = { title: "Settings" };

async function SettingsContent() {
  const { userId, profile } = await requireUser("/settings");
  const supabase = await createClient();
  // Read from the auth server: the session's claims keep the old email until they refresh.
  const [prefs, { data: auth }] = await Promise.all([getNotificationPreferences(userId), supabase.auth.getUser()]);
  const email = auth.user?.email;
  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Profile</h2>
          {email && <p className="text-sm text-muted">Signed in as {email}</p>}
        </div>
        <ProfileForm
          mode="settings"
          userId={userId}
          defaults={{
            full_name: profile.full_name ?? "",
            mobile_number: formatPhMobile(profile.mobile_number),
            avatar_url: profile.avatar_url ?? "",
          }}
        />
      </Card>
      <Card id="email" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Email</h2>
          <p className="text-sm text-muted">
            Used to sign in and to reach you. It changes after you confirm from both your current and new inbox.
          </p>
        </div>
        <ChangeEmailForm pendingEmail={auth.user?.new_email} />
      </Card>
      <Card id="password" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Password</h2>
          <p className="text-sm text-muted">Changing it signs you out on your other devices.</p>
        </div>
        <ChangePasswordForm />
      </Card>
      <Card id="notifications" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Notifications</h2>
          <p className="text-sm text-muted">Everything also shows under the bell. Choose how else to reach you.</p>
        </div>
        <NotificationSettings emailEnabled={prefs.email_enabled} pushEnabled={prefs.push_enabled} />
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

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<PageSkeleton />}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}
