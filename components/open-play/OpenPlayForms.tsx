"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { hoursLabel } from "@/lib/bookings/status";
import { hostOpenPlay, joinOpenPlay, leaveOpenPlay, ownerHostOpenPlay } from "@/lib/open-play/actions";
import { MAX_PLAYERS_LIMIT, SKILL_LABELS, SKILL_LEVELS } from "@/lib/open-play/display";
import { hour12 } from "@/lib/schedule";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { FormMessages } from "@/components/ui/FormMessages";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";

function SelectField({
  id,
  name,
  label,
  state,
  defaultValue,
  children,
}: {
  id: string;
  name: string;
  label: string;
  state: FormState;
  defaultValue: string;
  children: React.ReactNode;
}) {
  const error = state.fieldErrors?.[name]?.[0];
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select
        id={id}
        name={name}
        defaultValue={state.values?.[name] ?? defaultValue}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {children}
      </Select>
      <FormError id={`${id}-error`} message={error} />
    </div>
  );
}

/** Title, max players, price, skill level, description. */
function SessionDetailsFields({ state, idPrefix, defaultMax }: { state: FormState; idPrefix: string; defaultMax: number }) {
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  return (
    <>
      <Field
        id={`${idPrefix}-title`}
        name="title"
        label="Title"
        placeholder="e.g. Friday night doubles"
        maxLength={80}
        required
        defaultValue={v.title}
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
          defaultValue={v.max_players ?? String(defaultMax)}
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
          defaultValue={v.price_per_person ?? "0"}
          hint="0 for free"
          errors={fe.price_per_person}
        />
        <SelectField id={`${idPrefix}-skill`} name="skill_level" label="Skill level" state={state} defaultValue="all">
          {SKILL_LEVELS.map((s) => (
            <option key={s} value={s}>
              {SKILL_LABELS[s]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextareaField
        id={`${idPrefix}-desc`}
        name="description"
        label="Description (optional)"
        rows={3}
        maxLength={1000}
        placeholder="Format, what to bring, how to pay you…"
        defaultValue={v.description}
        errors={fe.description}
      />
    </>
  );
}

/** Player: open a confirmed booking as Open Play. */
export function HostOpenPlayForm({ bookingId }: { bookingId: string }) {
  const [state, action] = useActionState<FormState, FormData>(hostOpenPlay, {});
  const [open, setOpen] = useState(false);
  if (!open && !state.error && !state.fieldErrors) {
    return (
      <Button variant="accent" onClick={() => setOpen(true)}>
        Host Open Play
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="booking_id" value={bookingId} />
      <SessionDetailsFields state={state} idPrefix="host" defaultMax={4} />
      <p className="text-xs text-muted">
        Players pay you directly. People who join see your first name and mobile number; the public sees only your first name.
      </p>
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingText="Opening…">Open to players</SubmitButton>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Not now
        </Button>
      </div>
    </form>
  );
}

export interface OwnerCourtOption {
  id: string;
  label: string;
}

/** Owner: book one of their courts and open it as Open Play. */
export function OwnerHostOpenPlayForm({ courts, today }: { courts: OwnerCourtOption[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(ownerHostOpenPlay, {});
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessages state={state} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectField id="op-court" name="court_id" label="Court" state={state} defaultValue={courts[0]?.id ?? ""}>
          {courts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </SelectField>
        <Field id="op-date" name="date" label="Date" type="date" min={today} required defaultValue={v.date ?? today} errors={fe.date} />
        <SelectField id="op-start" name="start_hour" label="Start time" state={state} defaultValue="18">
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>
              {hour12(h)}
            </option>
          ))}
        </SelectField>
        <SelectField id="op-hours" name="hours" label="How long" state={state} defaultValue="2">
          {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {hoursLabel(n)}
            </option>
          ))}
        </SelectField>
      </div>
      <SessionDetailsFields state={state} idPrefix="op" defaultMax={8} />
      <p className="text-xs text-muted">
        This books the court for you right away (no payment) and lists the session publicly. Cancel the booking to cancel the session.
      </p>
      <SubmitButton pendingText="Creating…">Create Open Play</SubmitButton>
    </form>
  );
}

/** Join a session. */
export function JoinOpenPlayForm({ id, label }: { id: string; label: string }) {
  const [state, action] = useActionState<FormState, FormData>(joinOpenPlay, {});
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <SubmitButton size="lg" fullWidth pendingText="Joining…">
        {label}
      </SubmitButton>
    </form>
  );
}

/** Leave a session (with a confirm step). */
export function LeaveOpenPlayForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(leaveOpenPlay, {});
  const [confirming, setConfirming] = useState(false);
  if (!confirming && !state.error) {
    return (
      <Button variant="secondary" onClick={() => setConfirming(true)}>
        Leave session
      </Button>
    );
  }
  return (
    <form action={action} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="id" value={id} />
      <p className="text-sm font-medium">Leave this session? Your spot opens for someone else.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="danger" disabled={pending}>
          {pending ? "Leaving…" : "Yes, leave"}
        </Button>
        <Button variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
          Stay in
        </Button>
      </div>
    </form>
  );
}
