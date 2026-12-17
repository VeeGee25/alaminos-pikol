"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { deleteCourt, setBookableUntil, setCourtActive, updateCourtDetails } from "@/lib/owner/actions";
import { bookingWindowPresets, formatManila, manilaDateString } from "@/lib/time";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function CourtDetailsForm({
  court,
}: {
  court: { id: string; name: string; surface: string | null; is_indoor: boolean; has_lights: boolean };
}) {
  const [state, action] = useActionState<FormState, FormData>(updateCourtDetails, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={court.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Court name" required defaultValue={court.name} errors={state.fieldErrors?.name} />
        <Field name="surface" label="Surface (optional)" defaultValue={court.surface ?? ""} errors={state.fieldErrors?.surface} />
      </div>
      <div className="flex flex-wrap gap-x-6">
        <Checkbox name="is_indoor" label="Indoor / covered" defaultChecked={court.is_indoor} />
        <Checkbox name="has_lights" label="Has lights for night play" defaultChecked={court.has_lights} />
      </div>
      <SubmitButton pendingText="Saving…">Save court</SubmitButton>
    </form>
  );
}

function dateLabel(day: string, pattern = "EEE, MMM d, yyyy"): string {
  return formatManila(`${day}T12:00:00+08:00`, pattern);
}

/**
 * How far ahead players can book: a quick choice (weeks or months from today)
 * or any date, for every court at the venue. Opening a month that wasn't
 * open before notifies every player (see the courts_notify_window_opened
 * trigger).
 */
export function BookableUntilForm({
  venueId,
  value,
  mixed,
}: {
  venueId: string;
  value: string | null;
  /** The courts currently have different windows; saving lines them up. */
  mixed: boolean;
}) {
  const [state, action] = useActionState<FormState, FormData>(setBookableUntil, {});
  const inputRef = useRef<HTMLInputElement>(null);
  const presetId = useId();
  const presets = bookingWindowPresets(manilaDateString(new Date()));

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <p className="text-sm text-muted">
        {value
          ? `Players can book up to ${dateLabel(value, "EEEE, MMMM d, yyyy")}.`
          : "No booking window yet. Players can't book this venue until you set one."}{" "}
        It applies to every court here. Open more dates whenever you&apos;re ready. When you open a new month, players
        get a notification with a Book now button.
      </p>
      {mixed && (
        <p className="text-sm text-pending">
          Your courts currently have different booking windows. Saving gives them all the date below.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={presetId}>Open bookings for</Label>
          <Select
            id={presetId}
            defaultValue=""
            onChange={(e) => {
              if (inputRef.current && e.target.value) inputRef.current.value = e.target.value;
            }}
          >
            <option value="">Choose a length…</option>
            {presets.map((p) => (
              <option key={p.label} value={p.until}>
                {p.label} · until {dateLabel(p.until, "MMM d, yyyy")}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="bookable_until">Bookable until</Label>
          <input
            ref={inputRef}
            id="bookable_until"
            name="bookable_until"
            type="date"
            defaultValue={value ?? ""}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-base"
          />
        </div>
      </div>
      <SubmitButton pendingText="Saving…">Save booking window</SubmitButton>
      {state.fieldErrors?.bookable_until && <p className="text-sm text-error">{state.fieldErrors.bookable_until[0]}</p>}
    </form>
  );
}

export function CourtActiveForm({ courtId, active, problems }: { courtId: string; active: boolean; problems: string[] }) {
  const [state, action] = useActionState<FormState, FormData>(setCourtActive, {});
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      <p className="text-sm text-muted">
        {active
          ? "This court is active. Players can see it and book open hours."
          : "This court is inactive. Players can't see it."}
      </p>
      {!active && problems.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-pending">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {active ? (
        <SubmitButton variant="secondary" pendingText="Saving…">
          Make inactive
        </SubmitButton>
      ) : (
        <SubmitButton disabled={problems.length > 0} pendingText="Activating…">
          Activate court
        </SubmitButton>
      )}
    </form>
  );
}

const HOLD_MS = 3000;

/** Delete needs a press-and-hold of 3 seconds, so it can't happen by a stray tap. */
export function DeleteCourtForm({ courtId, venueId, active }: { courtId: string; venueId: string; active: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteCourt, {});
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<number | null>(null);
  const [holding, setHolding] = useState(false);

  function start() {
    if (active || pending || timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      formRef.current?.requestSubmit();
    }, HOLD_MS);
  }
  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  }
  useEffect(() => cancel, []);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="venue_id" value={venueId} />
      <p className="text-sm text-muted">
        {active
          ? "Make the court inactive before deleting it."
          : "Deleting removes the court and its hours and rates. Press and hold the button for 3 seconds."}
      </p>
      <button
        type="button"
        disabled={active || pending}
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            start();
          }
        }}
        onKeyUp={cancel}
        onBlur={cancel}
        onContextMenu={(e) => e.preventDefault()}
        className="relative inline-flex min-h-11 touch-none select-none items-center justify-center overflow-hidden rounded-xl bg-error px-5 font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 bg-black/30"
          style={{ width: holding ? "100%" : "0%", transition: holding ? `width ${HOLD_MS}ms linear` : "none" }}
        />
        <span className="relative">{pending ? "Deleting…" : holding ? "Keep holding…" : "Hold to delete court"}</span>
      </button>
    </form>
  );
}
