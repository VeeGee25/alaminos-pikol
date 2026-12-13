"use client";

import { useActionState, useId, useRef } from "react";
import type { FormState } from "@/lib/auth/actions";
import {
  copyCourtSchedule,
  deleteCourt,
  setBookableUntil,
  setCourtActive,
  updateCourtDetails,
} from "@/lib/owner/actions";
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
 * or any date, for this court or every court at the venue. Opening a month
 * that wasn't open before notifies every player (see the
 * courts_notify_window_opened trigger).
 */
export function BookableUntilForm({
  courtId,
  value,
  otherCourts,
}: {
  courtId: string;
  value: string | null;
  /** Other courts at the venue; when there are any, "apply to all" is offered. */
  otherCourts: number;
}) {
  const [state, action] = useActionState<FormState, FormData>(setBookableUntil, {});
  const inputRef = useRef<HTMLInputElement>(null);
  const presetId = useId();
  const presets = bookingWindowPresets(manilaDateString(new Date()));

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <p className="text-sm text-muted">
        {value
          ? `Players can book up to ${dateLabel(value, "EEEE, MMMM d, yyyy")}.`
          : "No booking window yet. Players can't book this court until you set one."}{" "}
        Open more dates whenever you&apos;re ready. When you open a new month, players get a notification with a Book now
        button.
      </p>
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
      {otherCourts > 0 && (
        <Checkbox
          name="all_courts"
          value="1"
          defaultChecked
          label={`Apply to all ${otherCourts + 1} courts at this venue`}
        />
      )}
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

export function CopyScheduleForm({ courtId, siblings }: { courtId: string; siblings: Array<{ id: string; name: string }> }) {
  const [state, action] = useActionState<FormState, FormData>(copyCourtSchedule, {});
  return (
    <form
      action={action}
      className="space-y-3"
      onSubmit={(e) => {
        if (!confirm("Replace this court's hours and rates with the other court's?")) e.preventDefault();
      }}
    >
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48">
          <Label htmlFor="from_court_id">Copy hours and rates from</Label>
          <Select id="from_court_id" name="from_court_id" defaultValue={siblings[0]?.id}>
            {siblings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <SubmitButton variant="secondary" pendingText="Copying…">
          Copy
        </SubmitButton>
      </div>
    </form>
  );
}

export function DeleteCourtForm({ courtId, venueId, active }: { courtId: string; venueId: string; active: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(deleteCourt, {});
  return (
    <form
      action={action}
      className="space-y-3"
      onSubmit={(e) => {
        if (!confirm("Delete this court? This can't be undone.")) e.preventDefault();
      }}
    >
      <FormMessages state={state} />
      <input type="hidden" name="court_id" value={courtId} />
      <input type="hidden" name="venue_id" value={venueId} />
      <p className="text-sm text-muted">
        {active ? "Make the court inactive before deleting it." : "Deleting removes the court and its hours and rates."}
      </p>
      <SubmitButton variant="danger" disabled={active} pendingText="Deleting…">
        Delete court
      </SubmitButton>
    </form>
  );
}
