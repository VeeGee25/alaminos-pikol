"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import { createClosure, type ClosureFormState } from "@/lib/closures/actions";
import type { OwnerVenueCourts } from "@/lib/closures/queries";
import { bookingTimeLabel, CANCEL_REASON_LABELS, type CancelReason } from "@/lib/bookings/status";
import { hour12 } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { formatPhMobile } from "@/lib/validators/profile";
import { closureSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

const closureOptions = {
  read: (data: FormData) => ({
    ...Object.fromEntries(data),
    court_ids: data.getAll("court_ids"),
    all_courts: data.has("all_courts"),
    ...(data.has("all_day") ? { start_hour: "0", end_hour: "24" } : {}),
  }),
  related: { start_date: ["end_date"], start_hour: ["end_date"], end_hour: ["end_date"], all_day: ["end_date"] },
};

const START_HOURS = Array.from({ length: 24 }, (_, h) => h);
const END_HOURS = Array.from({ length: 24 }, (_, h) => h + 1);

/**
 * Close one or more courts of a venue for a time range. Fields are controlled
 * so they survive the confirm step; submitting through onSubmit (not the form
 * action prop) avoids React's automatic form reset, which clears controlled
 * selects.
 */
export function ClosureForm({ venues, today }: { venues: OwnerVenueCourts[]; today: string }) {
  const [result, action, pending] = useActionState<ClosureFormState, FormData>(createClosure, {});
  const [state, check] = useLiveErrors(closureSchema, result, closureOptions);
  const [venueId, setVenueId] = useState(venues.length === 1 ? venues[0].id : "");
  const [allCourts, setAllCourts] = useState(true);
  const [courtIds, setCourtIds] = useState<string[]>([]);
  const [allDay, setAllDay] = useState(true);
  const [startDate, setStartDate] = useState(today);
  const [startHour, setStartHour] = useState("8");
  const [endDate, setEndDate] = useState(today);
  const [endHour, setEndHour] = useState("12");
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");
  // Editing anything after the warning asks again.
  const [dismissedFor, setDismissedFor] = useState<ClosureFormState | null>(null);

  const venue = venues.find((v) => v.id === venueId);
  const fe = state.fieldErrors ?? {};
  const confirming = state.conflicts !== undefined && dismissedFor !== state;
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setDismissedFor(state);
  };

  // Said back before closing, so a wrong venue or date is caught here.
  const courtNames = allCourts ? "all courts" : venue?.courts.filter((c) => courtIds.includes(c.id)).map((c) => c.name).join(", ");
  const day = (d: string) => (d ? formatManila(`${d}T12:00:00+08:00`, "EEE, MMM d") : "");
  const when = allDay
    ? `${startDate === endDate ? day(startDate) : `${day(startDate)} to ${day(endDate)}`}, all day`
    : `${day(startDate)} ${hour12(Number(startHour))} to ${startDate === endDate ? "" : `${day(endDate)} `}${Number(endHour) === 24 ? "midnight" : hour12(Number(endHour))}`;

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => action(data));
  }

  return (
    <form onChange={check} onSubmit={onSubmit} className="space-y-4" noValidate>
      <FormMessages state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="cl-venue">Venue</Label>
          <Select
            id="cl-venue"
            name="venue_id"
            value={venueId}
            onChange={(e) => {
              edit(setVenueId)(e.target.value);
              setCourtIds([]);
            }}
          >
            {venues.length > 1 && (
              <option value="" disabled>
                Choose a venue
              </option>
            )}
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
          <FormError message={fe.venue_id?.[0]} />
        </div>
        <div>
          <Label htmlFor="cl-reason">Reason</Label>
          <Select id="cl-reason" name="reason" value={reason} onChange={(e) => edit(setReason)(e.target.value as CancelReason)} aria-invalid={!!fe.reason || undefined}>
            <option value="" disabled>
              Choose a reason
            </option>
            {(Object.keys(CANCEL_REASON_LABELS) as CancelReason[]).map((r) => (
              <option key={r} value={r}>
                {CANCEL_REASON_LABELS[r]}
              </option>
            ))}
          </Select>
          <FormError message={fe.reason?.[0]} />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Courts</legend>
        <Checkbox name="all_courts" label="All courts at this venue" checked={allCourts} onChange={(e) => edit(setAllCourts)(e.target.checked)} />
        {!allCourts && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 pl-1">
            {venue?.courts.map((c) => (
              <Checkbox
                key={c.id}
                name="court_ids"
                value={c.id}
                label={c.is_active ? c.name : `${c.name} (inactive)`}
                checked={courtIds.includes(c.id)}
                onChange={(e) => edit(setCourtIds)(e.target.checked ? [...courtIds, c.id] : courtIds.filter((x) => x !== c.id))}
              />
            ))}
          </div>
        )}
        <FormError message={fe.court_ids?.[0]} />
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">When</legend>
        <Checkbox name="all_day" label="Whole days" checked={allDay} onChange={(e) => edit(setAllDay)(e.target.checked)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="cl-start-date">{allDay ? "From" : "Starts"}</Label>
            <div className="flex gap-2">
              <Input id="cl-start-date" type="date" name="start_date" min={today} value={startDate} onChange={(e) => {
                edit(setStartDate)(e.target.value);
                if (endDate < e.target.value) setEndDate(e.target.value);
              }} />
              {!allDay && (
                <Select aria-label="Start time" name="start_hour" value={startHour} onChange={(e) => edit(setStartHour)(e.target.value)}>
                  {START_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {hour12(h)}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <FormError message={fe.start_date?.[0]} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="cl-end-date">{allDay ? "Through" : "Ends"}</Label>
            <div className="flex gap-2">
              <Input id="cl-end-date" type="date" name="end_date" min={startDate || today} value={endDate} onChange={(e) => edit(setEndDate)(e.target.value)} />
              {!allDay && (
                <Select aria-label="End time" name="end_hour" value={endHour} onChange={(e) => edit(setEndHour)(e.target.value)}>
                  {END_HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h === 24 ? "12 AM (midnight)" : hour12(h)}
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <FormError message={fe.end_date?.[0] ?? fe.end_hour?.[0]} />
          </div>
        </div>
        <p className="text-xs text-muted">
          {allDay ? "Closes from midnight at the start of the first day to midnight after the last day." : "Times are on the hour."}
        </p>
      </fieldset>

      <div>
        <Label htmlFor="cl-note">Note for players (optional)</Label>
        <Textarea id="cl-note" name="note" rows={2} maxLength={500} value={note} onChange={(e) => edit(setNote)(e.target.value)} placeholder="For example: typhoon signal no. 1, courts are flooded." />
        <FormError message={fe.note?.[0]} />
      </div>

      {confirming ? (
        <div className="space-y-3">
          <p className="text-pretty font-semibold">
            Close {courtNames} at {venue?.name}: {when}?
          </p>
          <Alert tone="warning">
            {state.conflicts === 0 ? (
              "No bookings are affected. Players won't be able to book these hours."
            ) : (
              <>
                This closure affects {state.conflicts} {state.conflicts === 1 ? "booking" : "bookings"}. A game in progress is charged
                only for the hours played. Those players will see your reason{note.trim() ? " and note" : ""}, and removing the closure
                later does not bring their bookings back.
              </>
            )}
          </Alert>
          {!!state.affected?.length && (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {state.affected.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold">{a.name}</span>
                    <span className="block text-muted">
                      {bookingTimeLabel(a.startsAt, a.endsAt)} · {a.court}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="font-semibold text-error">{a.cancelled ? "Cancelled" : "Ends early"}</span>
                    {a.mobile && (
                      <a href={`tel:${a.mobile}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline">
                        {formatPhMobile(a.mobile)}
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="confirm" value="1" variant="danger" disabled={pending}>
              {pending
                ? "Closing…"
                : state.conflicts
                  ? `Close courts (${state.conflicts} ${state.conflicts === 1 ? "booking" : "bookings"} affected)`
                  : "Yes, close courts"}
            </Button>
            <Button variant="ghost" onClick={() => setDismissedFor(state)} disabled={pending}>
              Change details
            </Button>
          </div>
        </div>
      ) : (
        <Button type="submit" disabled={pending || !venueId}>
          {pending ? "Checking…" : "Close courts"}
        </Button>
      )}
    </form>
  );
}
