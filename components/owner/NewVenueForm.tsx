"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { createVenue } from "@/lib/owner/actions";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { BarangayInput } from "./BarangayInput";
import { LocationPicker } from "./LocationPicker";
import { clearDraft, readDraft, saveDraft } from "./venueDraft";
import { venueCreateSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

interface Props {
  /** Admins pass their own action to create the venue for an owner. */
  submit?: (prev: FormState, fd: FormData) => Promise<FormState>;
  /** Extra first field, such as the owner picker. */
  children?: (state: FormState) => ReactNode;
  note?: string;
  /** Admins fill this in for someone else, so the wording changes. */
  audience?: "owner" | "admin";
}

const never = () => () => {};

export function NewVenueForm(props: Props) {
  // The draft lives in the browser, so the form is remounted with it once there.
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const [round, setRound] = useState(0);
  return <DraftedForm key={`${inBrowser}-${round}`} inBrowser={inBrowser} onStartOver={() => setRound((r) => r + 1)} {...props} />;
}

function DraftedForm({
  submit = createVenue,
  children,
  note = "Your venue stays hidden until you publish it.",
  audience = "owner",
  inBrowser,
  onStartOver,
}: Props & { inBrowser: boolean; onStartOver: () => void }) {
  const [draft] = useState(() => (inBrowser ? readDraft(audience) : null));
  const form = useRef<HTMLFormElement>(null);
  // Sent and not refused: leaving the page then means the venue was created.
  const sent = useRef(false);
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => submit(prev, fd), {}), {});
  const [state, check] = useLiveErrors(venueCreateSchema, result);
  const v = state.values ?? draft ?? {};

  useEffect(() => {
    if (result.error || result.fieldErrors) sent.current = false;
  }, [result]);

  useEffect(() => {
    const el = form.current;
    if (!inBrowser || !el) return;
    const save = () => {
      if (!sent.current) saveDraft(audience, el);
    };
    // On a timer, because the map pin changes without any input event.
    const timer = window.setInterval(save, 1000);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", save);
      if (sent.current) clearDraft(audience);
      else save();
    };
  }, [audience, inBrowser]);

  return (
    <form
      ref={form}
      onChange={check}
      onSubmit={() => {
        sent.current = true;
      }}
      onReset={keepInput}
      action={action}
      className="space-y-5"
      noValidate
    >
      {draft && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-primary-light px-3 py-1 text-sm">
          <span>We kept what you typed last time.</span>
          <Button
            variant="ghost"
            className="px-3"
            onClick={() => {
              if (!window.confirm("Clear everything and start over?")) return;
              sent.current = true;
              clearDraft(audience);
              onStartOver();
            }}
          >
            Start over
          </Button>
        </div>
      )}
      <FormMessages state={state} />
      {children?.({ ...state, values: v })}
      <Field name="name" label="Venue name *" required defaultValue={v.name} errors={state.fieldErrors?.name} />
      <BarangayInput defaultValue={v.barangay} errors={state.fieldErrors?.barangay} />
      <Field
        name="address"
        label="Street address (optional)"
        placeholder="e.g. Quezon Ave. corner Rizal St."
        defaultValue={v.address}
        errors={state.fieldErrors?.address}
      />
      <Field
        name="contact_number"
        label="Venue contact number (optional)"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        defaultValue={v.contact_number}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="description"
        label="Description (optional)"
        rows={4}
        placeholder={audience === "admin" ? "Surface, parking, what stands out…" : "Surface, parking, what makes your courts great…"}
        defaultValue={v.description}
        errors={state.fieldErrors?.description}
      />
      <LocationPicker
        required
        audience={audience}
        defaultLat={v.lat}
        defaultLng={v.lng}
        error={state.fieldErrors?.lat?.[0] ?? state.fieldErrors?.lng?.[0]}
      />
      <SubmitButton size="lg" fullWidth pendingText="Creating…">
        Create venue
      </SubmitButton>
      <p className="text-center text-xs text-muted">{note}</p>
    </form>
  );
}
