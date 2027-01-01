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
import { MAX_PLAYERS_LIMIT, pricePerPersonLabel, SKILL_LABELS, SKILL_LEVELS, type SkillLevel } from "@/lib/open-play/display";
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
  taken = 0,
  keepPrice = false,
}: {
  state: FormState;
  idPrefix: string;
  defaults: SessionDefaults;
  /** The court cost, to suggest an even split while the price is untouched. */
  courtTotal?: number;
  autoFocus?: boolean;
  /** People already in, who can't be pushed out by a lower limit. */
  taken?: number;
  /** Editing: a change of max players leaves the price alone. */
  keepPrice?: boolean;
}) {
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  const split = (players: string) => {
    const n = Number(players);
    return courtTotal && Number.isInteger(n) && n >= 2 ? String(Math.ceil(courtTotal / n)) : null;
  };
  const [max, setMax] = useState(v.max_players ?? String(defaults.max_players));
  const [price, setPrice] = useState(v.price_per_person ?? defaults.price_per_person);
  const [priceTyped, setPriceTyped] = useState(keepPrice);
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
          min={Math.max(2, taken)}
          max={MAX_PLAYERS_LIMIT}
          step={1}
          required
          value={max}
          onChange={(e) => {
            setMax(e.target.value);
            const next = split(e.target.value);
            if (!priceTyped && next) setPrice(next);
          }}
          hint={taken > 1 ? `Including you. ${taken} already in.` : "Including you"}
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

/** A refusal shows at the top of a long form, out of sight of its button: bring it into view. */
function useShowError(result: FormState) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result.error) box.current?.scrollIntoView({ block: "center" });
  }, [result]);
  return box;
}

function TopError({ message, ref }: { message?: string; ref: React.Ref<HTMLDivElement> }) {
  if (!message) return null;
  return (
    <div ref={ref}>
      <Alert tone="error">{message}</Alert>
    </div>
  );
}

/** Player: open a confirmed booking as Open Play. */
export function HostOpenPlayForm({
  bookingId,
  total,
  suggestedTitle,
  defaultOpen = false,
}: {
  bookingId: string;
  total: number;
  suggestedTitle?: string;
  /** Arrived here to host: skip the first button. */
  defaultOpen?: boolean;
}) {
  const [result, action] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => hostOpenPlay(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(playerHostSchema, result);
  const errorBox = useShowError(result);
  const [open, setOpen] = useState(defaultOpen);
  // Once opened the form stays mounted, so "Not now" doesn't throw away typing.
  const [used, setUsed] = useState(defaultOpen);
  // "Not now" also dismisses the failed result that was holding the form open.
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const failed = !!(result.error || result.fieldErrors) && dismissed !== result;
  const showing = open || failed;
  const trigger = useReturnFocus(showing);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const title = showing ? form.current?.querySelector<HTMLInputElement>('input[name="title"]') : null;
    // Centred, so the phone's tab bar doesn't cover the field.
    title?.scrollIntoView({ block: "center" });
    title?.focus({ preventScroll: true });
  }, [showing]);

  return (
    <>
      {!showing && (
        <Button
          ref={trigger}
          variant="accent"
          onClick={() => {
            setUsed(true);
            setOpen(true);
          }}
        >
          Host Open Play
        </Button>
      )}
      {(used || showing) && (
        <form ref={form} hidden={!showing} onChange={check} onReset={keepInput} action={action} className="space-y-4" noValidate>
          <TopError ref={errorBox} message={state.error} />
          <input type="hidden" name="booking_id" value={bookingId} />
          <SessionDetailsFields
            state={state}
            idPrefix="host"
            defaults={{ title: suggestedTitle, max_players: 4, price_per_person: String(Math.ceil(total / 4)) }}
            courtTotal={total}
          />
          <p className="text-pretty text-xs text-muted">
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
      )}
    </>
  );
}

interface EditProps {
  id: string;
  defaults: SessionDefaults;
  courtTotal?: number;
  /** People in the session, the host included. */
  taken: number;
}

/** Host: change a session that hasn't started. */
export function EditSessionForm({ closed, ...props }: EditProps & { closed: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<string>();
  // Closing or reopening afterwards makes "Changes saved" old news.
  const [wasClosed, setWasClosed] = useState(closed);
  if (wasClosed !== closed) {
    setWasClosed(closed);
    setSaved(undefined);
  }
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
  // Mounted only while open, so Cancel forgets a rejected attempt.
  return (
    <EditFields
      {...props}
      onSaved={(message) => {
        setSaved(message);
        setOpen(false);
      }}
      onCancel={() => setOpen(false)}
    />
  );
}

function EditFields({
  id,
  defaults,
  courtTotal,
  taken,
  onSaved,
  onCancel,
}: EditProps & { onSaved: (message: string) => void; onCancel: () => void }) {
  const [result, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const next = await reachServer(() => updateOpenPlay(prev, fd), prev);
    if (next.message && !next.error) onSaved(next.message);
    return next;
  }, {});
  const [state, check] = useLiveErrors(sessionEditSchema, result);
  const errorBox = useShowError(result);
  // The higher price waiting for a second yes.
  const [rise, setRise] = useState<number | null>(null);
  const others = taken - 1;

  return (
    <form
      onChange={(e) => {
        setRise(null);
        check(e);
      }}
      onReset={keepInput}
      onSubmit={(e) => {
        const data = Object.fromEntries(new FormData(e.currentTarget));
        const price = Number(data.price_per_person);
        if (others > 0 && price > Number(defaults.price_per_person) && price !== rise && sessionEditSchema.safeParse(data).success) {
          e.preventDefault();
          setRise(price);
        }
      }}
      action={action}
      className="w-full space-y-4"
      noValidate
    >
      <TopError ref={errorBox} message={state.error} />
      <input type="hidden" name="id" value={id} />
      <SessionDetailsFields state={state} idPrefix="edit" defaults={defaults} courtTotal={courtTotal} taken={taken} keepPrice autoFocus />
      <p className="text-xs text-muted">Players are notified if the price changes.</p>
      {rise !== null && (
        <p role="alert" className="text-sm font-medium">
          {others} {others === 1 ? "player" : "players"} will be told the price is now {peso(rise)}. Save it?
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Saving…">{rise !== null ? "Yes, save" : "Save changes"}</SubmitButton>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Host: stop new joins while keeping the court, or reopen. */
export function CloseSessionForm({ id, closed }: { id: string; closed: boolean }) {
  const [state, action] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => setOpenPlayClosed(prev, fd), prev),
    {},
  );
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

/** Moves the screen reader and keyboard to what just happened. */
export function FocusOnMount({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1} className="rounded-xl focus-visible:outline-none">
      {children}
    </div>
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
  const [state, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => removeOpenPlayPlayer(prev, fd), prev),
    {},
  );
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
  closed = false,
  children,
}: {
  id: string;
  mode: "join" | "leave" | "none";
  joinLabel: string;
  /** Closed to new players: leaving is for good. */
  closed?: boolean;
  /** Notes that go with the button. */
  children?: React.ReactNode;
}) {
  const [joinState, join] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => joinOpenPlay(prev, fd), prev),
    {},
  );
  const [leaveState, leave, leaving] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => leaveOpenPlay(prev, fd), prev),
    {},
  );
  const error = mode === "leave" ? leaveState.error : (joinState.error ?? leaveState.error);

  if (mode === "none") return error ? <Alert tone="error">{error}</Alert> : null;
  return (
    <Card className="space-y-3">
      {error && <Alert tone="error">{error}</Alert>}
      {mode === "join" ? (
        <>
          {/* What joining shares and costs is read before the button. */}
          {children}
          <form action={join}>
            <input type="hidden" name="id" value={id} />
            <SubmitButton size="lg" fullWidth pendingText="Joining…">
              {joinLabel}
            </SubmitButton>
          </form>
        </>
      ) : (
        <>
          {children}
          <ConfirmSubmit
            trigger="Leave session"
            question={
              closed
                ? "The host closed this session. If you leave, you can't rejoin."
                : "Leave this session? Your spot opens for someone else."
            }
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
            {days.slice(0, showAll ? days.length : 3).map((d) => (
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
  const [result, action, pending] = useActionState<FormState, FormData>(
    (prev, fd) => reachServer(() => ownerHostOpenPlay(prev, fd), prev),
    {},
  );
  const [state, check] = useLiveErrors(ownerHostSchema, result);
  const errorBox = useShowError(result);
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
  const notFree = listed && free < hours;
  const warning = useRef<HTMLParagraphElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  // The completed form waiting for a yes; a new server answer drops it.
  const [asking, setAsking] = useState<{ data: FormData; after: FormState } | null>(null);
  const confirming = asking?.after === result ? asking.data : null;

  return (
    <form
      onChange={(e) => {
        setAsking(null);
        check(e);
      }}
      action={action}
      // Submitting by hand keeps what was typed: a form action resets the fields.
      onSubmit={(e) => {
        e.preventDefault();
        if (notFree) {
          warning.current?.focus();
          return;
        }
        const data = new FormData(e.currentTarget);
        // Only ask to book once the form is complete; otherwise show what's wrong.
        if (ownerHostSchema.safeParse(Object.fromEntries(data)).success) setAsking({ data, after: result });
        else startTransition(() => action(data));
      }}
      className="space-y-4"
      noValidate
    >
      <TopError ref={errorBox} message={state.error} />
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
          setAsking(null);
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
      {notFree && (
        <p ref={warning} tabIndex={-1} role="status" className="text-sm font-medium text-error">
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
      {confirming ? (
        <div className="space-y-3 rounded-xl border border-border p-4">
          <p className="text-sm font-semibold">Book the court and list this publicly?</p>
          <p className="text-pretty text-sm text-muted">
            {courts.find((c) => c.id === courtId)?.label} · {when} ·{" "}
            {pricePerPersonLabel(Number(confirming.get("price_per_person")))} · up to {String(confirming.get("max_players"))} players
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} aria-busy={pending || undefined} onClick={() => startTransition(() => action(confirming))}>
              {pending ? "Creating…" : "Yes, book and list"}
            </Button>
            <Button
              variant="ghost"
              autoFocus
              disabled={pending}
              onClick={() => {
                setAsking(null);
                requestAnimationFrame(() => createButton.current?.focus());
              }}
            >
              Go back
            </Button>
          </div>
        </div>
      ) : (
        <Button ref={createButton} type="submit" disabled={pending} aria-busy={pending || undefined}>
          {pending ? "Creating…" : "Create Open Play"}
        </Button>
      )}
    </form>
  );
}
