import type { FormState } from "@/lib/auth/actions";
import { Alert } from "./Alert";

/** Form-level error / success message for a useActionState result. */
export function FormMessages({ state }: { state: Pick<FormState, "error" | "message"> }) {
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  if (state.message) return <Alert tone="success">{state.message}</Alert>;
  return null;
}
