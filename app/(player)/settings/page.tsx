import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { formatPhMobile } from "@/lib/validators/profile";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { NotificationSettings } from "@/components/notifications/PushControls";
import { getNotificationPreferences } from "@/lib/notifications/queries";

export const metadata: Metadata = { title: "Settings" };

async function SettingsContent() {
  const { userId, email, profile } = await requireUser("/settings");
  const prefs = await getNotificationPreferences(userId);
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
      <Card id="notifications" className="scroll-mt-20 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Notifications</h2>
          <p className="text-sm text-muted">Everything also shows under the bell. Choose how else to reach you.</p>
        </div>
        <NotificationSettings emailEnabled={prefs.email_enabled} pushEnabled={prefs.push_enabled} />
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
