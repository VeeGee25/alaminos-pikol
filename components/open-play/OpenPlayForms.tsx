"use client";

import { startTransition, useActionState, useState, useEffect, useRef } from "react";
import type { FormState } from "@/lib/auth/actions";
import { hoursLabel } from "@/lib/bookings/status";
import {
  hostOpenPlay,
  joinOpenPlay,
  leaveOpenPlay,
  ownerHostOpenPlay,
  removeOpenPlayPlayer,
  setOpenPlayClosed,
  updateOpenPlay,
} from "@/lib/open-play/actions";
import { MAX_PLAYERS_LIMIT, SKILL_LABELS, SKILL_LEVELS, type SkillLevel } from "@/lib/open-play/display";
import { VACANCY_DAYS, vacantHoursFrom, type VacantDay } from "@/lib/open-play/vacancy";
import { hour12, peso, rangeLabel } from "@/lib/schedule";
import { formatManila, manilaDateHourToUtc } from "@/lib/time";
import { Alert } from "@/components/ui/Alert";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { playerHostSchema, ownerHostSchema, sessionEditSchema } from "@/lib/validators/forms";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { keepInput, reachServer } from "@/lib/reach-server";

interface SessionDefaults {
  title?: string;
  max_players: number;
  price_per_person: string;
  skill_level?: SkillLevel;
  description?: string;
}

/** Title, max players, price, skill level, description. */
function SessionDetailsFields({
  state,
  idPrefix,
  defaults,
  courtTotal,
  autoFocus,
}: {
  state: FormState;
  idPrefix: string;
  defaults: SessionDefaults;
  /** The court cost, to suggest an even split while the price is untouched. */
  courtTotal?: number;
  autoFocus?: boolean;
}) {
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  const split = (players: string) => {
    const n = Number(players);
    return courtTotal && Number.isInteger(n) && n >= 2 ? String(Math.ceil(courtTotal / n)) : null;
  };
  const [max, setMax] = useState(v.max_players ?? String(defaults.max_players));
  const [price, setPrice] = useState(v.price_per_person ?? defaults.price_per_person);
  const [priceTyped, setPriceTyped] = useState(false);
  const skill = v.skill_level ?? defaults.skill_level ?? "all";
  const showTotal = !!courtTotal && Number(max) >= 2 && price !== "" && Number(price) >= 0;

  return (
    <>
      <Field
        id={`${idPrefix}-title`}
        name="title"
        label="Title"
        placeholder="e.g. Friday night doubles"
        maxLength={80}
        required
        autoFocus={autoFocus}
        defaultValue={v.title ?? defaults.title}
        errors={fe.title}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          id={`${idPrefix}-max`}
          name="max_players"
          label="Max players"
          type="number"
          inputMode="numeric"
          min={2}
          max={MAX_PLAYERS_LIMIT}
          step={1}
          required
          value={max}
          onChange={(e) => {
            setMax(e.target.value);
            const next = split(e.target.value);
            if (!priceTyped && next) setPrice(next);
          }}
          hint="Including you"
          errors={fe.max_players}
        />
        <Field
          id={`${idPrefix}-price`}
          name="price_per_person"
          label="Price per person (₱)"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          required
          value={price}
          onChange={(e) => {
            setPrice(e.target.value);
            setPriceTyped(true);
          }}
          hint="0 for free"
          errors={fe.price_per_person}
        />
        <div>
          <Label htmlFor={`${idPrefix}-skill`}>Skill level</Label>
          {/* Keyed so a value echoed back after an error is applied. */}
          <Select key={skill} id={`${idPrefix}-skill`} name="skill_level" defaultValue={skill}>
            {SKILL_LEVELS.map((s) => (
              <option key={s} value={s}>
                {SKILL_LABELS[s]}
              </option>
            ))}
          </Select>
          <FormError id={`${idPrefix}-skill-error`} message={fe.skill_level?.[0]} />
        </div>
      </div>
      {showTotal && (
        <p className="text-sm tabular-nums text-muted" aria-live="polite">
          {max} players × {peso(Number(price))} = {peso(Number(max) * Number(price))}; the court costs {peso(courtTotal)}.
        </p>
      )}
      <TextareaField
        id={`${idPrefix}-desc`}
        name="description"
        label="Description (optional)"
        rows={3}
        maxLength={1000}
        placeholder="Format, what to bring, how to pay you…"
        defaultValue={v.description ?? defaults.description}
        errors={fe.description}
      />
    </>
  );
}

/** Returns focus to the trigger once the thing it opened is closed again. */
function useReturnFocus(open: boolean) {
  const trigger = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (open) opened.current = true;
    else if (opened.current) {
      opened.current = false;
      trigger.current?.focus();
    }
  }, [open]);
  return trigger;
}

/** Player: open a confirmed booking as Open Play. */
export function HostOpenPlayForm({ bookingId, total }: { bookingId: string; total: number }) {
  const [result, action] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => hostOpenPlay(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(playerHostSchema, result);
  const [open, setOpen] = useState(false);
  // "Not now" also dismisses the failed result that was holding the form open.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const failed = !!(result.error || result.fieldErrors) && dismissed !== result;
  const showing = open || failed;
  const trigger = useReturnFocus(showing);

  if (!showing) {
    return (
      <Button ref={trigger} variant="accent" onClick={() => setOpen(true)}>
        Host Open Play
      </Button>
    );
  }
  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="booking_id" value={bookingId} />
      <SessionDetailsFields
        state={state}
        idPrefix="host"
        defaults={{ max_players: 4, price_per_person: String(Math.ceil(total / 4)) }}
        courtTotal={total}
        autoFocus
      />
      <p className="text-xs text-muted">
        Players pay you directly. People who join see your first name and mobile number; the public sees only your first name.
      </p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Opening…">Open to players</SubmitButton>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setDismissed(result);
          }}
        >
          Not now
        </Button>
      </div>
    </form>
  );
}

/** Host: change a session that hasn't started. */
export function EditSessionForm({ id, defaults, courtTotal }: { id: string; defaults: SessionDefaults; courtTotal?: number }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string>();
  const [result, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const next = await updateOpenPlay(prev, fd);
    setSaved(next.message);
    if (next.message) setOpen(false);
    return next;
  }, {});
  const [state, check] = useLiveErrors(sessionEditSchema, result);
  const trigger = useReturnFocus(open);

  if (!open) {
    return (
      <div className="space-y-2">
        {saved && <Alert tone="success">{saved}</Alert>}
        <Button
          ref={trigger}
          variant="secondary"
          onClick={() => {
            setSaved(undefined);
            setOpen(true);
          }}
        >
          Edit session
        </Button>
      </div>
    );
  }
  return (
    <form onChange={check} action={action} className="w-full space-y-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="id" value={id} />
      <SessionDetailsFields state={state} idPrefix="edit" defaults={defaults} courtTotal={courtTotal} autoFocus />
      <p className="text-xs text-muted">Players are notified if the price changes.</p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Host: stop new joins while keeping the court, or reopen. */
export function CloseSessionForm({ id, closed }: { id: string; closed: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(setOpenPlayClosed, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="closed" value={closed ? "0" : "1"} />
      <SubmitButton variant="secondary" pendingText="Saving…">
        {closed ? "Reopen to new players" : "Close to new players"}
      </SubmitButton>
    </form>
  );
}

/** A button that asks before submitting its form, keeping keyboard focus in place. */
function ConfirmSubmit({
  trigger,
  triggerVariant = "secondary",
  question,
  confirm,
  pendingText,
  cancel,
  action,
  pending,
  fields,
}: {
  trigger: React.ReactNode;
  triggerVariant?: ButtonProps["variant"];
  question: string;
  confirm: string;
  pendingText: string;
  cancel: string;
  action: (data: FormData) => void;
  pending: boolean;
  fields: Record<string, string>;
}) {
  const [confirming, setConfirming] = useState(false);
  const button = useReturnFocus(confirming);
  if (!confirming) {
    return (
      <Button ref={button} variant={triggerVariant} onClick={() => setConfirming(true)}>
        {trigger}
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p className="text-sm font-medium">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? pendingText : confirm}
        </Button>
        {/* The safe choice takes focus. */}
        <Button variant="ghost" autoFocus onClick={() => setConfirming(false)} disabled={pending}>
          {cancel}
        </Button>
      </div>
    </form>
  );
}

/** Host: take a player out of the session. */
export function RemovePlayerForm({ id, userId, name }: { id: string; userId: string; name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(removeOpenPlayPlayer, {});
  return (
    <div className="space-y-2">
      <FormMessages state={state} />
      <ConfirmSubmit
        trigger={
          <>
            Remove<span className="sr-only"> {name}</span>
          </>
        }
        triggerVariant="ghost"
        question={`Remove ${name}? They are notified and can't rejoin.`}
        confirm="Yes, remove"
        pendingText="Removing…"
        cancel="Keep"
        action={action}
        pending={pending}
        fields={{ id, user_id: userId }}
      />
    </div>
  );
}

/**
 * Join or leave. It stays mounted when the page refreshes, so an error such as
 * "just filled up" is still there after the button it belonged to is gone.
 */
export function ViewerPanel({
  id,
  mode,
  joinLabel,
  children,
}: {
  id: string;
  mode: "join" | "leave" | "none";
  joinLabel: string;
  /** Notes that go with the button. */
  children?: React.ReactNode;
}) {
  const [joinState, join] = useActionState<FormState, FormData>(joinOpenPlay, {});
  const [leaveState, leave, leaving] = useActionState<FormState, FormData>(leaveOpenPlay, {});
  const error = mode === "leave" ? leaveState.error : (joinState.error ?? leaveState.error);

  if (mode === "none") return error ? <Alert tone="error">{error}</Alert> : null;
  return (
    <Card className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      {mode === "join" ? (
        <>
          <form action={join}>
            <input type="hidden" name="id" value={id} />
            <SubmitButton size="lg" fullWidth pendingText="Joining…">
              {joinLabel}
            </SubmitButton>
          </form>
          {children}
        </>
      ) : (
        <>
          {children}
          <ConfirmSubmit
            trigger="Leave session"
            question="Leave this session? Your spot opens for someone else."
            confirm="Yes, leave"
            pendingText="Leaving…"
            cancel="Stay in"
            action={leave}
            pending={leaving}
            fields={{ id }}
          />
        </>
      )}
    </Card>
  );
}

export interface OwnerCourtOption {
  id: string;
  label: string;
  /** Vacant hours from today, `VACANCY_DAYS` days. */
  days: VacantDay[];
}

const dayLabel = (date: string, today: string) =>
  `${date === today ? "Today, " : ""}${formatManila(manilaDateHourToUtc(date, 12), "EEE, MMM d")}`;

/** The court's vacant times; picking one fills in the date and start time. */
function VacantTimes({
  days,
  today,
  date,
  start,
  onPick,
}: {
  days: VacantDay[];
  today: string;
  date: string;
  start: number;
  onPick: (date: string, start: number) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <p className="text-sm font-semibold">Vacant times</p>
      {days.every((d) => d.ranges.length === 0) ? (
        <p className="text-sm text-muted">
          No vacant hours in the next {VACANCY_DAYS} days. Check this court&apos;s opening hours, rates and booking window.
        </p>
      ) : (
        <>
          <p className="text-xs text-muted">Tap a time to start there, then set how long below.</p>
          <ul className="space-y-2">
            {days.slice(0, showAll ? days.length : 7).map((d) => (
              <li key={d.date} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <span className="text-sm sm:w-36 sm:shrink-0">{dayLabel(d.date, today)}</span>
                {d.ranges.length === 0 ? (
                  <span className="text-sm text-muted">No vacant time</span>
                ) : (
                  <span className="flex flex-wrap gap-2">
                    {d.ranges.map((r) => {
                      const selected = d.date === date && start >= r.start && start < r.end;
                      return (
                        <Button
                          key={r.start}
                          variant={selected ? "primary" : "secondary"}
                          aria-pressed={selected}
                          aria-label={`${dayLabel(d.date, today)}, vacant ${rangeLabel(r.start, r.end)}`}
                          onClick={() => onPick(d.date, r.start)}
                        >
                          {rangeLabel(r.start, r.end)}
                        </Button>
                      );
                    })}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <Button variant="ghost" onClick={() => setShowAll(!showAll)}>
            {showAll ? "Show fewer days" : "Show more days"}
          </Button>
        </>
      )}
    </div>
  );
}

/** Owner: book one of their courts and open it as Open Play. */
export function OwnerHostOpenPlayForm({ courts, today }: { courts: OwnerCourtOption[]; today: string }) {
  const [result, action, pending] = useActionState<FormState, FormData>(ownerHostOpenPlay, {});
  const [state, check] = useLiveErrors(ownerHostSchema, result);
  const fe = state.fieldErrors ?? {};
  const [courtId, setCourtId] = useState(courts[0]?.id ?? "");
  // Start on the next free time, preferring an evening.
  const [first] = useState(() => {
    for (const day of courts[0]?.days ?? []) {
      const range = day.ranges.find((r) => r.end > 18) ?? day.ranges[0];
      if (range) return { date: day.date, start: Math.max(range.start, range.end > 18 ? 18 : range.start) };
    }
    return { date: today, start: 18 };
  });
  const [date, setDate] = useState(first.date);
  const [start, setStart] = useState(first.start);
  const [hours, setHours] = useState(() => Math.max(1, Math.min(2, vacantHoursFrom(courts[0]?.days ?? [], first.date, first.start))));
  const days = courts.find((c) => c.id === courtId)?.days ?? [];
  // Only dates in the list can be judged; the database checks the rest.
  const listed = days.some((d) => d.date === date);
  const free = vacantHoursFrom(days, date, start);
  const when = date ? `${dayLabel(date, today)}, ${rangeLabel(start, (start + hours) % 24 || 24)}` : "";

  return (
    <form onChange={check}
      action={action}
      // Submitting by hand keeps what was typed: a form action resets the fields.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        // Only ask to book once the form is complete; otherwise show what's wrong.
        const complete = ownerHostSchema.safeParse(Object.fromEntries(data)).success;
        if (complete && !window.confirm(`Book the court on ${when} and list this Open Play publicly?`)) return;
        startTransition(() => action(data));
      }}
      className="space-y-4"
      noValidate
    >
      <FormMessages state={state} />
      <div>
        <Label htmlFor="op-court">Court</Label>
        <Select id="op-court" name="court_id" value={courtId} onChange={(e) => setCourtId(e.target.value)}>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </Select>
        <FormError id="op-court-error" message={fe.court_id?.[0]} />
      </div>
      <VacantTimes
        days={days}
        today={today}
        date={date}
        start={start}
        onPick={(d, h) => {
          setDate(d);
          setStart(h);
          setHours(Math.min(hours, vacantHoursFrom(days, d, h)));
        }}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          id="op-date"
          name="date"
          label="Date"
          type="date"
          min={today}
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          errors={fe.date}
        />
        <div>
          <Label htmlFor="op-start">Start time</Label>
          <Select id="op-start" name="start_hour" value={start} onChange={(e) => setStart(Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {hour12(h)}
              </option>
            ))}
          </Select>
          <FormError id="op-start-error" message={fe.start_hour?.[0]} />
        </div>
        <div>
          <Label htmlFor="op-hours">How long</Label>
          <Select id="op-hours" name="hours" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {hoursLabel(n)}
              </option>
            ))}
          </Select>
          <FormError id="op-hours-error" message={fe.hours?.[0]} />
        </div>
      </div>
      {when && (
        <p className="text-sm font-medium" aria-live="polite">
          Selected: {when}
        </p>
      )}
      {listed && free < hours && (
        <p role="status" className="text-sm font-medium text-error">
          {free === 0
            ? `${hour12(start)} isn't vacant on this date.`
            : `Only ${hoursLabel(free)} vacant from ${hour12(start)}.`}{" "}
          Pick a vacant time above.
        </p>
      )}
      <SessionDetailsFields state={state} idPrefix="op" defaults={{ max_players: 8, price_per_person: "0" }} />
      <p className="text-xs text-muted">
        This books the court for you right away (no payment) and lists the session publicly. Cancel the booking to cancel the session.
      </p>
      <Button type="submit" disabled={pending} aria-busy={pending || undefined}>
        {pending ? "Creating…" : "Create Open Play"}
      </Button>
    </form>
  );
}
