"use client";

import { useActionState, useId, useRef } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { MarkSaved } from "@/components/owner/UnsavedGuard";
import { deleteCourt, setBookableUntil, setCourtActive, updateCourtDetails } from "@/lib/owner/actions";
import { bookingWindowPresets, formatManila, manilaDateString } from "@/lib/time";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { Checkbox } from "@/components/ui/Checkbox";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { courtSchema, bookableUntilSchema } from "@/lib/validators/venue";
import { z } from "zod";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

const bookableSchema = z.object({ bookable_until: bookableUntilSchema });

export function CourtDetailsForm({
  court,
}: {
  court: { id: string; name: string; surface: string | null; is_indoor: boolean; has_lights: boolean };
}) {
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => updateCourtDetails(prev, fd), {}), {});
  const [state, check] = useLiveErrors(courtSchema, result);
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <MarkSaved state={result} />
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
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => setBookableUntil(prev, fd), {}), {});
  const [state, check] = useLiveErrors(bookableSchema, result);
  const inputRef = useRef<HTMLInputElement>(null);
  const presetId = useId();
  const presets = bookingWindowPresets(manilaDateString(new Date()));

  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <MarkSaved state={result} />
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
            min={manilaDateString(new Date())}
            defaultValue={value ?? ""}
            className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-base"
          />
        </div>
      </div>
      <SubmitButton
        pendingText="Saving…"
        onClick={(e) => {
          const next = inputRef.current?.value;
          if (next === undefined || next === (value ?? "")) return;
          const newMonth = next.slice(0, 7) > (value ?? manilaDateString(new Date())).slice(0, 7);
          const question = next
            ? value && next < value
              ? `Shorten the booking window to ${dateLabel(next)}? Players won't be able to make new bookings after that date.`
              : `Let players book up to ${dateLabel(next)}?${newMonth ? " Opening a new month notifies every player." : ""}`
            : "Clear the booking date? Players won't be able to book any court here until you set a new one.";
          if (!window.confirm(question)) e.preventDefault();
        }}
      >
        Save booking window
      </SubmitButton>
      {state.fieldErrors?.bookable_until && <p className="text-sm text-error">{state.fieldErrors.bookable_until[0]}</p>}
    </form>
  );
}

export function CourtActiveForm({
  courtId,
  active,
  problems,
  compact = false,
}: {
  courtId: string;
  active: boolean;
  problems: string[];
  /** On the court's row, where the badges already say it is inactive. */
  compact?: boolean;
}) {
  const [state, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => setCourtActive(prev, fd), {}), {});
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="active" value={active ? "false" : "true"} />
      {!compact && (
      <p className="text-sm text-muted">
        {active
          ? "This court is active. Players can see it and book open hours."
          : "This court is inactive. Players can't see it."}
      </p>
      )}
      {!active && problems.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm text-pending">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {active ? (
        <SubmitButton
          variant="secondary"
          pendingText="Saving…"
          onClick={(e) => {
            if (!window.confirm("Make this court inactive? Players won't be able to see it or make new bookings on it."))
              e.preventDefault();
          }}
        >
          Make inactive
        </SubmitButton>
      ) : compact && problems.length > 0 ? null : (
        <SubmitButton disabled={problems.length > 0} pendingText="Activating…">
          Activate court
        </SubmitButton>
      )}
    </form>
  );
}

/** Delete: hold 3 seconds on a phone, a confirmation on desktop. */
export function DeleteCourtForm({ courtId, venueId, active }: { courtId: string; venueId: string; active: boolean }) {
  const [state, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => deleteCourt(prev, fd), {}), {});
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="venue_id" value={venueId} />
      <p className="text-sm text-muted">
        {active
          ? "Make the court inactive before deleting it."
          : "Deleting removes the court and its hours and rates."}
      </p>
      <DeleteButton
        disabled={active}
        pendingText="Deleting…"
        confirmMessage="Delete this court? Its hours and rates are removed too. This can't be undone."
      >
        Delete court
      </DeleteButton>
    </form>
  );
}
