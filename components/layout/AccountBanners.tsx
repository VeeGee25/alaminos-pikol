import Link from "next/link";
import { getSessionProfile } from "@/lib/auth/guards";
import { HideOn } from "./HideOn";

/** Site-wide notices for the signed-in user (suspended / incomplete profile). */
export async function AccountBanners() {
  const session = await getSessionProfile();
  if (!session) return null;
  const { profile } = session;

  if (profile.is_suspended) {
    return (
      <div role="alert" className="bg-error-soft text-error">
        <p className="mx-auto max-w-6xl px-4 py-2 text-sm">
          <strong>Account suspended.</strong> You can still browse, but you can&apos;t book, join Open Play or post reviews.
        </p>
      </div>
    );
  }

  if (!profile.profile_completed) {
    return (
      <HideOn path="/onboarding">
        <div role="status" className="bg-pending-soft text-pending">
          <p className="mx-auto max-w-6xl px-4 py-2 text-sm">
            <strong>Complete your profile</strong> to book courts.{" "}
            <Link href="/onboarding" className="font-semibold underline underline-offset-2">
              Add your name and mobile number
            </Link>
          </p>
        </div>
      </HideOn>
    );
  }
  return null;
}
