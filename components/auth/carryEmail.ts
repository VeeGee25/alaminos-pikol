const KEY = "auth-email";

/**
 * Ref for the email input on the log-in, sign-up and reset forms, so an address
 * typed on one is already there on the next. Kept in this tab only.
 */
export function carryEmail(input: HTMLInputElement | null) {
  if (!input) return;
  if (!input.value) input.value = sessionStorage.getItem(KEY) ?? "";
  const save = () => sessionStorage.setItem(KEY, input.value);
  input.addEventListener("input", save);
  return () => input.removeEventListener("input", save);
}
