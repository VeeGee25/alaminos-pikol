"use client";

import { useState, useTransition, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { hoursLabel } from "@/lib/bookings/status";
import { addWalkIn, removeWalkIn } from "@/lib/owner/walk-in-actions";

const OFFLINE = "That didn't send. Check your connection and try again.";

/** A calendar cell's button and the dialog it opens. The dialog only exists while open. */
function CellDialog({
  label,
  className,
  title,
  subtitle,
  trigger,
  children,
}: {
  label: string;
  className: string;
  title: string;
  subtitle: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const close = () => {
    setOpen(false);
    button?.focus();
  };
  return (
    <>
      <button ref={setButton} type="button" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)} className={className}>
        {trigger}
      </button>
      {open && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          aria-label={title}
          onClose={close}
          className="m-0 mt-auto w-full max-w-none space-y-4 rounded-t-card bg-surface p-5 text-left text-sm text-text backdrop:bg-text/40 md:m-auto md:max-w-sm md:rounded-card"
        >
          <div>
            <h2 className="text-lg font-bold">{title}</h2>
            <p className="text-muted">{subtitle}</p>
          </div>
          {children(close)}
        </dialog>
      )}
    </>
  );
}

/** An open hour: reserve it for someone who walked in or called. */
export function AddWalkIn({
  courtId,
  startsAt,
  maxHours,
  when,
  label,
  className,
  children,
}: {
  courtId: string;
  startsAt: string;
  /** Open hours in a row from here. */
  maxHours: number;
  when: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  const [name, setName] = useState("");
  const [hours, setHours] = useState(1);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function save(close: () => void) {
    setError("");
    start(async () => {
      try {
        const result = await addWalkIn({ courtId, startsAt, hours, name });
        if (result.error) setError(result.error);
        else close();
      } catch (e) {
        unstable_rethrow(e);
        setError(OFFLINE);
      }
    });
  }

  return (
    <CellDialog label={label} className={className} title="Add a walk-in" subtitle={when} trigger={children}>
      {(close) => (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(close);
          }}
        >
          {error && (
            <p role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-error">
              {error}
            </p>
          )}
          <Field
            id={`walk-in-${courtId}-${startsAt}`}
            name="name"
            label="Name (optional)"
            hint="Signed-in players see it on the calendar, so a first name is enough."
            maxLength={40}
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div>
            <Label htmlFor={`walk-in-hours-${courtId}-${startsAt}`}>How long</Label>
            <Select id={`walk-in-hours-${courtId}-${startsAt}`} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {Array.from({ length: maxHours }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {hoursLabel(n)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Reserve"}
            </Button>
            <Button variant="ghost" onClick={close} disabled={pending}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </CellDialog>
  );
}

/** A walk-in already on the calendar. */
export function WalkInDetails({
  id,
  name,
  when,
  label,
  className,
  children,
}: {
  id: string;
  name: string;
  when: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function remove(close: () => void) {
    setError("");
    start(async () => {
      try {
        const result = await removeWalkIn(id);
        if (result.error) setError(result.error);
        else close();
      } catch (e) {
        unstable_rethrow(e);
        setError(OFFLINE);
      }
    });
  }

  return (
    <CellDialog label={label} className={className} title={name} subtitle={`Walk-in · ${when}`} trigger={children}>
      {(close) => (
        <div className="space-y-4">
          {error && (
            <p role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-error">
              {error}
            </p>
          )}
          <p>Removing it opens these hours to players again and takes it out of your sales.</p>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => remove(close)} disabled={pending}>
              {pending ? "Removing…" : "Remove walk-in"}
            </Button>
            <Button variant="ghost" onClick={close} disabled={pending}>
              Keep
            </Button>
          </div>
        </div>
      )}
    </CellDialog>
  );
}
