import { RequestAlert } from "@/components/booking/RequestAlert";
import { getSessionProfile } from "@/lib/auth/guards";

/** Reads the session, so render it inside <Suspense>. */
export async function OwnerRequestAlert() {
  const session = await getSessionProfile();
  if (!session || session.profile.role === "player") return null;
  // The device's countdown is corrected against this.
  const serverNow = new Date().getTime();
  return <RequestAlert ownerId={session.userId} serverNow={serverNow} />;
}
