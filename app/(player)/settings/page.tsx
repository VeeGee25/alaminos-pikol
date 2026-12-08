import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { formatPhMobile } from "@/lib/validators/profile";
import { signOut } from "@/lib/auth/actions";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Settings" };

async function SettingsContent() {
  const { userId, email, profile } = await requireUser("/settings");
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
      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-sm text-muted">Email and browser push settings arrive in a later update.</p>
      </Card>
      <form action={signOut}>
        <Button type="submit" variant="secondary" fullWidth size="lg">
          Sign out
        </Button>
      </form>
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
