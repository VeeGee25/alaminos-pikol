"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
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
import { formatPhMobile } from "@/lib/validators/profile";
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
  contactNumber: string | null;
  returnPath: string;
  /** The picked hours stopped being free while the sheet was open. */
  gone: boolean;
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

const METHOD_KEY = "ap:pay-method";

/** The method used last time, if the browser remembers one. */
function lastMethod(): PaymentMethod | null {
  try {
    const saved = localStorage.getItem(METHOD_KEY);
    return saved && saved in PAYMENT_METHOD_LABELS ? (saved as PaymentMethod) : null;
  } catch {
    return null;
  }
}

/** Errors that no retry of the same hours can fix. */
const SLOT_GONE = /taken|just booked|reserved|closed|passed|started|opening hours|no rate|open through/i;

/** Confirm sheet: server-computed price, payment method, policy, then book. */
export function BookingSheet(props: Props) {
  const { courtId, startsAt, hours, onClose } = props;
  const supabase = useMemo(() => createClient(), []);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstMethodRef = useRef<HTMLInputElement>(null);
  const [methodMissing, setMethodMissing] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<{ text: string; retry: boolean } | null>(null);
  const [quoteTry, setQuoteTry] = useState(0);
  // The sheet only ever mounts in the browser, after a tap.
  const [method, setMethod] = useState<PaymentMethod | null>(lastMethod);
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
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
        // Messages raised by the database are written for people; anything else is a connection fault.
        const known = !!error && ["P0001", "P0002", "22023", "42501"].includes(error.code);
        setQuoteError(
          known
            ? { text: error.message, retry: false }
            : { text: "We couldn't get the price. Check your connection and try again.", retry: true },
        );
        return;
      }
      const q = data as { breakdown: unknown; total: number | string; ends_at: string };
      setQuote({ lines: parseBreakdown(q.breakdown), total: Number(q.total), endsAt: q.ends_at });
    });
    return () => {
      ignore = true;
    };
  }, [supabase, courtId, startsAt, hours, quoteTry]);

  const startsSoon = now !== null && new Date(startsAt).getTime() / 1000 - now < 30 * 60;
  const cutoffAt = new Date(new Date(startsAt).getTime() - props.cutoffHours * 3600_000);
  // Booking this close to the start means the cancel window has already closed.
  const windowClosed = props.cutoffHours > 0 && now !== null && cutoffAt.getTime() / 1000 < now;

  function submit() {
    if (!method) {
      setMethodMissing(true);
      firstMethodRef.current?.focus({ preventScroll: true });
      firstMethodRef.current?.closest("fieldset")?.scrollIntoView({ block: "center" });
      return;
    }
    setError(null);
    setOffline(false);
    try {
      localStorage.setItem(METHOD_KEY, method);
    } catch {
      // Private browsing: just don't remember it.
    }
    // Comes back with the hours still picked if booking has to stop for a login or profile step.
    const sep = props.returnPath.includes("?") ? "&" : "?";
    const returnTo = `${props.returnPath}${sep}start=${encodeURIComponent(startsAt)}&hours=${hours}`;
    startTransition(async () => {
      try {
        const result = await createBooking({ courtId, startsAt, hours, paymentMethod: method, displayName, returnTo });
        if (result?.error) setError(result.error);
      } catch (e) {
        unstable_rethrow(e);
        setOffline(true);
      }
    });
  }

  // While sending, the live update may be this very booking.
  const gone = props.gone && !pending && !offline;
  const taken = gone || (!!quoteError && !quoteError.retry) || SLOT_GONE.test(error ?? "");

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="booking-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onClose();
      }}
      // A second Escape or back gesture can close the dialog without asking.
      onClose={() => {
        const dialog = dialogRef.current;
        if (!dialog || dialog.open) return;
        if (pending) dialog.showModal();
        else onClose();
      }}
      className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-hidden rounded-t-card bg-surface p-0 text-text backdrop:bg-text/40 md:m-auto md:max-w-lg md:rounded-card"
    >
      <div className="flex max-h-[85dvh] flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 md:p-6">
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
          <Alert tone="error">
            <p>{quoteError.text}</p>
            {quoteError.retry && (
              <Button
                variant="secondary"
                className="mt-2"
                onClick={() => {
                  setQuoteError(null);
                  setQuoteTry((n) => n + 1);
                }}
              >
                Try again
              </Button>
            )}
          </Alert>
        ) : !quote ? (
          <div aria-busy="true" className="h-28 motion-safe:animate-pulse rounded-xl bg-border/40" />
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

        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold">How will you pay?</legend>
          <p className="text-sm text-muted">You pay after you play. Your booking doesn&apos;t need payment to be confirmed.</p>
          {methodMissing && (
            <p id="payment-method-error" role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-sm text-error">
              Choose how you&apos;ll pay.
            </p>
          )}
          {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((m, i) => (
            <label
              key={m}
              className={cn(
                "flex cursor-pointer gap-3 rounded-xl border p-3",
                method === m ? "border-primary bg-primary-light/50" : "border-border",
              )}
            >
              <input
                ref={i === 0 ? firstMethodRef : undefined}
                aria-describedby={methodMissing ? "payment-method-error" : undefined}
                type="radio"
                name="payment_method"
                value={m}
                checked={method === m}
                onChange={() => {
                  setMethod(m);
                  setMethodMissing(false);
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

        <div className="space-y-1 text-sm">
          <p className="font-semibold">Cancellation policy</p>
          <p className="text-pretty text-muted">
            {props.cutoffHours < 0
              ? "This venue doesn't allow cancellations. Once your booking is confirmed, it can't be cancelled in the app. You can still withdraw a request before the venue confirms it."
              : props.cutoffHours === 0
              ? "You can cancel in the app any time before your booking starts."
              : windowClosed
              ? `This booking starts in less than ${hoursLabel(props.cutoffHours)}, inside the venue's cancellation window, so it can't be cancelled in the app once confirmed.${
                  startsSoon ? "" : " You can still withdraw the request before the venue confirms it."
                }`
              : `You can cancel in the app until ${formatManila(cutoffAt, "EEE, MMM d, h a")} (${props.cutoffHours} ${
                  props.cutoffHours === 1 ? "hour" : "hours"
                } before start).`}
          </p>
          {props.cutoffHours !== 0 && props.contactNumber && (
            <p className="text-muted">
              If something comes up, call the venue at{" "}
              <a href={`tel:${props.contactNumber}`} className="font-semibold text-primary underline">
                {formatPhMobile(props.contactNumber)}
              </a>
              .
            </p>
          )}
          {props.policyNote && <p className="whitespace-pre-line text-muted">{props.policyNote}</p>}
        </div>

        <Alert tone="info">
          {startsSoon
            ? "This starts in less than 30 minutes, so it's confirmed right away."
            : "The venue has 5 minutes to accept. If they don't respond, your booking is confirmed automatically."}
        </Alert>
      </div>

      {/* Pinned, so the Book button and its price never scroll out of reach. */}
      <div className="max-h-[50%] shrink-0 space-y-3 overflow-y-auto border-t border-border px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:px-6">
        {error && <Alert tone="error">{error}</Alert>}
        {gone && <Alert tone="error">These hours are no longer available. Please pick another time.</Alert>}
        {offline && (
          <Alert tone="error">
            Couldn&apos;t reach us. Check{" "}
            <Link href="/bookings" className="font-semibold underline">
              My bookings
            </Link>{" "}
            before trying again.
          </Alert>
        )}

        <div className="flex justify-end gap-2">
          {taken ? (
            <Button variant="secondary" onClick={() => onClose("taken")}>
              Pick another time
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => onClose()} disabled={pending}>
              Back
            </Button>
          )}
          <Button className="flex-1 sm:flex-none" onClick={submit} disabled={pending || !quote || !!quoteError || taken} aria-busy={pending || undefined}>
            {pending ? "Booking…" : quote ? `Book for ${peso(quote.total)}` : "Book"}
          </Button>
        </div>
      </div>
      </div>
    </dialog>
  );
}
