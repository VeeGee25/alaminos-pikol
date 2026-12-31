import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/lib/auth/actions";

/** Runs a server action from the browser, keeping the form on screen if the connection drops. */
export async function reachServer(call: () => Promise<FormState>, prev: FormState): Promise<FormState> {
  try {
    return await call();
  } catch (e) {
    unstable_rethrow(e); // redirects
    return { ...prev, error: "We couldn't reach the server. Check your connection and try again." };
  }
}
