"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { hoursLabel } from "@/lib/bookings/status";
import { addWalkIn, removeWalkIn } from "@/lib/owner/walk-in-actions";
import type { WalkInSlot } from "@/lib/owner/walk-in-slots";
import { peso } from "@/lib/schedule";

const OFFLINE = "That didn't send. Check your connection and try again.";
const NOTICE = "walk-in-notice";

/** The cell that opened a dialog is replaced on save, so the confirmation lives elsewhere. */
function announce(text: string) {
  window.dispatchEvent(new CustomEvent(NOTICE, { detail: text }));
}

/** Where a saved or removed walk-in is confirmed; takes focus so nothing is lost. */
export function WalkInNotice() {
  const [text, setText] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const show = (e: Event) => setText((e as CustomEvent<string>).detail);
    window.addEventListener(NOTICE, show);
    return () => window.removeEventListener(NOTICE, show);
  }, []);
  useEffect(() => {
    if (text) box.current?.focus();
  }, [text]);
  return (
    <div ref={box} role="status" tabIndex={-1} className={text ? "" : "sr-only"}>
      {text && <Alert tone="success">{text}</Alert>}
    </div>
  );
}

/** A button and the dialog it opens. The dialog only exists while open. */
function CellDialog({
  label,
  className,
  title,
  subtitle,
  trigger,
  cell,
  secondary = false,
  onClosed,
  children,
}: {
  label: string;
  className: string;
  title: string;
  subtitle: string;
  trigger: ReactNode;
  /** The calendar's arrow-key position. */
  cell?: string;
  /** A later hour of a long block: clickable, but not a second stop. */
  secondary?: boolean;
  onClosed?: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const close = () => {
    setOpen(false);
    onClosed?.();
    if (button?.isConnected) button.focus();
  };
  return (
    <>
      <button
        ref={setButton}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        data-cell={cell}
        {...(secondary ? { tabIndex: -1, "aria-hidden": true } : {})}
        onClick={() => setOpen(true)}
        className={className}
      >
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

function ErrorText({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-error">
      {error}
    </p>
  ) : null;
}

/** Name, length and price for a walk-in; `slots` with more than one adds a start choice. */
function WalkInForm({ slots, close }: { slots: WalkInSlot[]; close: () => void }) {
  const [startIndex, setStartIndex] = useState(0);
  const [name, setName] = useState("");
  const [hours, setHours] = useState(1);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const slot = slots[startIndex];
  const length = Math.min(hours, slot.rates.length);
  const rates = slot.rates.slice(0, length);
  const total = rates.every((r) => r !== null) ? rates.reduce((a: number, r) => a + (r as number), 0) : null;
  const id = `walk-in-${slot.courtId}`;

  function save() {
    setError("");
    start(async () => {
      try {
        const result = await addWalkIn({ courtId: slot.courtId, startsAt: slot.startsAt, hours: length, name });
        if (result.error) return setError(result.error);
        announce(`Walk-in reserved: ${slot.when}, ${hoursLabel(length)}${total === null ? "" : `, ${peso(total)} to collect`}.`);
        close();
      } catch (e) {
        unstable_rethrow(e);
        setError(OFFLINE);
      }
    });
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <ErrorText error={error} />
      {slots.length > 1 && (
        <div>
          <Label htmlFor={`${id}-start`}>Start</Label>
          <Select id={`${id}-start`} value={startIndex} onChange={(e) => setStartIndex(Number(e.target.value))}>
            {slots.map((s, i) => (
              <option key={`${s.courtId}${s.startsAt}`} value={i}>
                {s.when}
              </option>
            ))}
          </Select>
        </div>
      )}
      <Field
        id={`${id}-name`}
        name="name"
        label="Name (optional)"
        hint="Signed-in players see it on the calendar, so a first name is enough."
        maxLength={40}
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div>
        <Label htmlFor={`${id}-hours`}>How long</Label>
        <Select id={`${id}-hours`} value={length} onChange={(e) => setHours(Number(e.target.value))}>
          {slot.rates.map((_, i) => (
            <option key={i} value={i + 1}>
              {hoursLabel(i + 1)}
            </option>
          ))}
        </Select>
      </div>
      <p className="flex justify-between border-t border-border pt-3 font-semibold tabular-nums" aria-live="polite">
        <span>{hoursLabel(length)}</span>
        <span>{total === null ? "No rate set" : peso(total)}</span>
      </p>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Reserve"}
        </Button>
        <Button variant="ghost" onClick={close} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** An open hour: reserve it for someone who walked in or called. */
export function AddWalkIn({
  slot,
  cell,
  label,
  className,
  children,
}: {
  slot: WalkInSlot;
  cell?: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <CellDialog label={label} cell={cell} className={className} title="Add a walk-in" subtitle={slot.when} trigger={children}>
      {(close) => <WalkInForm slots={[slot]} close={close} />}
    </CellDialog>
  );
}

/** The same form from the page header, choosing the court and hour. */
export function AddWalkInButton({ slots, day, className }: { slots: WalkInSlot[]; day: string; className: string }) {
  return (
    <CellDialog label="Add walk-in" className={className} title="Add a walk-in" subtitle={day} trigger="Add walk-in">
      {(close) =>
        slots.length > 0 ? (
          <WalkInForm slots={slots} close={close} />
        ) : (
          <div className="space-y-4">
            <p>No open hours left here. Pick another date or court on the calendar.</p>
            <Button variant="secondary" onClick={close}>
              Close
            </Button>
          </div>
        )
      }
    </CellDialog>
  );
}

interface ReservationProps {
  id: string;
  name: string;
  note?: string | null;
  when: string;
  label: string;
  className: string;
  cell?: string;
  secondary?: boolean;
  children: ReactNode;
}

/** A walk-in already on the calendar. */
export function WalkInDetails({ id, name, when, label, className, cell, secondary, children }: ReservationProps) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function remove(close: () => void) {
    setError("");
    start(async () => {
      try {
        const result = await removeWalkIn(id);
        if (result.error) return setError(result.error);
        announce(`Walk-in removed: ${name}, ${when}. Those hours are open again.`);
        close();
      } catch (e) {
        unstable_rethrow(e);
        setError(OFFLINE);
      }
    });
  }

  return (
    <CellDialog
      label={label}
      className={className}
      cell={cell}
      secondary={secondary}
      title={name}
      subtitle={`Walk-in · ${when}`}
      trigger={children}
      onClosed={() => setError("")}
    >
      {(close) => (
        <div className="space-y-4">
          <ErrorText error={error} />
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

/** A reservation from the owner's Google Sheet: read it here, change it there. */
export function SheetDetails({ name, note, when, label, className, cell, secondary, children }: ReservationProps) {
  return (
    <CellDialog
      label={label}
      className={className}
      cell={cell}
      secondary={secondary}
      title={name}
      subtitle={`From your Google Sheet · ${when}`}
      trigger={children}
    >
      {(close) => (
        <div className="space-y-4">
          {note && <p className="break-words">{note}</p>}
          <p className="text-muted">To change or remove it, edit your Google Sheet.</p>
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
        </div>
      )}
    </CellDialog>
  );
}
