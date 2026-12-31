"use client";

import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";

type FieldErrors = Record<string, string[] | undefined>;

interface Options {
  /** Turns the form into the schema's input. Defaults to one string per field. */
  read?: (data: FormData) => unknown;
  /** Fields whose error also depends on the edited one, e.g. { start_date: ["end_date"] }. */
  related?: Record<string, string[]>;
}

/**
 * Checks each field as it's edited, with the same schema the server uses.
 * Returns the action state with live errors laid over the server's, plus the
 * form's onChange handler. Untouched fields stay quiet until submit.
 */
export function useLiveErrors<S extends object>(
  schema: z.ZodType,
  state: S & { fieldErrors?: FieldErrors },
  { read = (data) => Object.fromEntries(data), related }: Options = {},
) {
  // Tied to the state it was typed over, so a new server answer replaces it.
  const [live, setLive] = useState<{ state: object; errors: FieldErrors }>({ state, errors: {} });
  const fieldErrors = live.state === state ? { ...state.fieldErrors, ...live.errors } : state.fieldErrors;

  // A failed submit can leave the first problem far above the button: go to it.
  useEffect(() => {
    if (!state.fieldErrors) return;
    const field = document.querySelector<HTMLElement>('[aria-invalid="true"]');
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
    // Only a new server answer moves the page, not typing.
  }, [state]);

  function onChange(e: FormEvent<HTMLFormElement>) {
    const { name } = e.target as HTMLInputElement;
    if (!name) return;
    const result = schema.safeParse(read(new FormData(e.currentTarget)));
    const found: FieldErrors = result.success ? {} : (z.flattenError(result.error).fieldErrors as FieldErrors);
    setLive((prev) => {
      const kept = prev.state === state ? prev.errors : {};
      const names = [...Object.keys(kept), name, ...(related?.[name] ?? [])];
      return { state, errors: Object.fromEntries(names.map((n) => [n, found[n]])) };
    });
  }

  return [{ ...state, fieldErrors }, onChange] as const;
}
