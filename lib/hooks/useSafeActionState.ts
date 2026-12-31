"use client";

import { unstable_rethrow } from "next/navigation";
import { useActionState } from "react";
import type { FormState } from "@/lib/auth/actions";

export const NO_CONNECTION = "Couldn't reach Alaminos Pikol. Check your connection and try again.";

/**
 * `useActionState` for a form action, where a request that never arrives becomes
 * a form error that keeps what was typed, instead of replacing the page.
 */
export function useSafeActionState<S extends FormState>(
  action: (prev: S, data: FormData) => Promise<S>,
  initial: S,
) {
  return useActionState<S, FormData>(async (prev, data) => {
    try {
      return await action(prev, data);
    } catch (error) {
      // Redirects travel as errors and must carry on.
      unstable_rethrow(error);
      const values = Object.fromEntries([...data].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
      return { ...prev, error: NO_CONNECTION, message: undefined, fieldErrors: undefined, values };
    }
  }, initial as Awaited<S>);
}
