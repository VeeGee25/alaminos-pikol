"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { createBooking } from "@/lib/bookings/actions";
import {
  bookingTimeLabel,
  groupBreakdown,
  hoursLabel,
  parseBreakdown,
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
  type PriceLine,
} from "@/lib/bookings/status";
import { formatManila } from "@/lib/time";
import { peso } from "@/lib/schedule";
import { useNowSeconds } from "@/lib/hooks/useNow";
import { cn } from "@/lib/cn";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

interface Props {
  courtId: string;
  courtName: string;
  venueName: string;
  startsAt: string;
  hours: number;
  cutoffHours: number;
  policyNote: string | null;
  returnPath: string;
  /** "taken": the slot is gone, so the calendar should reload. */
  onClose: (reason?: "taken") => void;
}

interface Quote {
  lines: PriceLine[];
  total: number;
  endsAt: string;
}

const PAYMENT_HELP: Record<PaymentMethod, string> = {
  gcash_qr: "After your game, send the amount to the venue's GCash and upload a screenshot with the reference number.",
  pay_at_venue: "Pay the venue in cash after your game.",
};

/** Confirm sheet: server-computed price, payment method, policy, then book. */
export function BookingSheet(props: Props) {
  const { courtId, startsAt, hours, onClose } = props;
  const supabase = useMemo(() => createClient(), []);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const now = useNowSeconds();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    let ignore = false;
    supabase.rpc("quote_booking", { p_court_id: courtId, p_starts_at: startsAt, p_hours: hours }).then(({ data, error }) => {
      if (ignore) return;
      if (error || !data || typeof data !== "object") {
        setQuoteError(error?.message || "We couldn't price that time. Please pick again.");
        return;
      }
      const q = data as { breakdown: unknown; total: number | string; ends_at: string };
      setQuote({ lines: parseBreakdown(q.breakdown), total: Number(q.total), endsAt: q.ends_at });
    });
    return () => {
      ignore = true;
    };
  }, [supabase, courtId, startsAt, hours]);

  const startsSoon = now !== null && new Date(startsAt).getTime() / 1000 - now < 30 * 60;
  const cutoffAt = new Date(new Date(startsAt).getTime() - props.cutoffHours * 3600_000);
  // Booking this close to the start means the cancel window has already closed.
  const windowClosed = props.cutoffHours > 0 && now !== null && cutoffAt.getTime() / 1000 < now;

  function submit() {
    if (!method) {
      setError("Choose how you'll pay.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await createBooking({ courtId, startsAt, hours, paymentMethod: method, displayName, returnTo: props.returnPath });
      if (result?.error) setError(result.error);
    });
  }

  const taken = !!quoteError || /taken|just booked/i.test(error ?? "");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="booking-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onClose();
      }}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-card bg-surface p-0 text-text backdrop:bg-text/40 md:m-auto md:max-w-lg md:rounded-card"
    >
      <div className="max-h-[85dvh] space-y-5 overflow-y-auto p-5 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="booking-sheet-title" className="text-xl font-bold">
              Review your booking
            </h2>
            <p className="text-sm text-muted">
              {props.courtName} · {props.venueName}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose()}
            disabled={pending}
            className="min-h-11 min-w-11 rounded-full text-xl text-muted hover:bg-primary-light"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {quoteError ? (
          <Alert tone="error">{quoteError}</Alert>
        ) : !quote ? (
          <div aria-busy="true" className="h-28 animate-pulse rounded-xl bg-border/40" />
        ) : (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="font-semibold">{bookingTimeLabel(startsAt, quote.endsAt)}</p>
            <ul className="space-y-1 text-sm">
              {groupBreakdown(quote.lines).map((g) => (
                <li key={g.from} className="flex justify-between gap-3">
                  <span className="text-muted">
                    {formatManila(g.from, "h a")}–{formatManila(g.to, "h a")} · {hoursLabel(g.hours)} × {peso(g.rate)}
                  </span>
                  <span>{peso(g.rate * g.hours)}</span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between border-t border-border pt-2 font-semibold">
              <span>Total ({hoursLabel(hours)})</span>
              <span>{peso(quote.total)}</span>
            </p>
          </div>
        )}

        <div>
          <Label htmlFor="booking-display-name">Name on the calendar (optional)</Label>
          <Input
            id="booking-display-name"
            value={displayName}
            maxLength={40}
            placeholder="e.g. Team Smash or Kuya Ben"
            autoComplete="off"
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <p className="mt-1 text-xs text-muted">Shown to signed-in players and the venue. Leave empty to show your first name.</p>
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">How will you pay?</legend>
          <p className="text-sm text-muted">You pay after you play. Your booking doesn&apos;t need payment to be confirmed.</p>
          {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m) => (
            <label
              key={m}
              className={cn(
                "flex cursor-pointer gap-3 rounded-xl border p-3",
                method === m ? "border-primary bg-primary-light/50" : "border-border",
              )}
            >
              <input
                type="radio"
                name="payment_method"
                value={m}
                checked={method === m}
                onChange={() => {
                  setMethod(m);
                  setError(null);
                }}
                className="mt-1 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block text-sm font-semibold">{PAYMENT_METHOD_LABELS[m]}</span>
                <span className="block text-sm text-muted">{PAYMENT_HELP[m]}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="space-y-1 text-sm">
          <p className="font-semibold">Cancellation policy</p>
          <p className="text-muted">
            {props.cutoffHours < 0
              ? "This venue doesn't allow cancellations. Once your booking is confirmed, it can't be cancelled in the app. You can still withdraw a request before the venue confirms it."
              : props.cutoffHours === 0
              ? "You can cancel in the app any time before your booking starts."
              : windowClosed
              ? `This booking starts in less than ${hoursLabel(props.cutoffHours)}, inside the venue's cancellation window, so it can't be cancelled in the app once confirmed.${
                  startsSoon ? "" : " You can still withdraw the request before the venue confirms it."
                } If something comes up, contact the venue.`
              : `You can cancel in the app until ${formatManila(cutoffAt, "EEE, MMM d, h a")} (${props.cutoffHours} ${
                  props.cutoffHours === 1 ? "hour" : "hours"
                } before start). After that, contact the venue.`}
          </p>
          {props.policyNote && <p className="whitespace-pre-line text-muted">{props.policyNote}</p>}
        </div>

        <Alert tone="info">
          {startsSoon
            ? "This starts in less than 30 minutes, so it's confirmed right away."
            : "The venue has 5 minutes to accept. If they don't respond, your booking is confirmed automatically."}
        </Alert>

        {error && <Alert tone="error">{error}</Alert>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {taken ? (
            <Button variant="secondary" onClick={() => onClose("taken")}>
              Pick another time
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => onClose()} disabled={pending}>
              Back
            </Button>
          )}
          <Button onClick={submit} disabled={pending || !quote || !!quoteError} aria-busy={pending || undefined}>
            {pending ? "Booking…" : quote ? `Book for ${peso(quote.total)}` : "Book"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
