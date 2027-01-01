import { unstable_rethrow } from "next/navigation";
import type { FormState } from "@/lib/auth/actions";

/**
 * For `<form onReset>`: React clears a form after its action, errors included.
 * This keeps what the person typed so they can fix it and save again.
 */
export function keepInput(e: { preventDefault(): void }) {
  e.preventDefault();
}

/** Runs a server action from the browser, keeping the form on screen if the connection drops. */
export async function reachServer(call: () => Promise<FormState>, prev: FormState): Promise<FormState> {
  try {
    return await call();
  } catch (e) {
    unstable_rethrow(e); // redirects
    return { ...prev, error: "We couldn't reach the server. Check your connection and try again." };
  }
}
