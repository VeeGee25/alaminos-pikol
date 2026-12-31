import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { NoShowForm, OwnerPaymentActions, PaymentProofForm, UnmarkPaidForm } from "@/components/payments/PaymentForms";
import type { OwnerBooking, PlayerBooking } from "@/lib/bookings/queries";
import {
  effectiveStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONES,
  playerPaymentStep,
  type PaymentStatus,
} from "@/lib/bookings/status";
import { signProofUrls, signVenueQrUrl } from "@/lib/payments/queries";
import { peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_STATUS_TONES[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

const PAYMENT_BANNERS: Record<string, { tone: "success" | "info"; text: string }> = {
  sent: { tone: "success", text: "Payment proof sent. The venue will check it and confirm." },
  confirmed: { tone: "success", text: "Payment confirmed. The player has been notified." },
  rejected: { tone: "info", text: "Payment rejected. The player has been asked to send it again." },
  no_show: { tone: "info", text: "Marked as a no-show." },
  no_show_undone: { tone: "info", text: "No-show removed." },
  unmarked: { tone: "info", text: "Marked as not paid." },
  changed: { tone: "info", text: "That booking changed before your action went through, so nothing was done. Check its status below." },
  not_sent: { tone: "info", text: "Your payment proof wasn't sent because this booking changed. Check its status below." },
};

export function PaymentBanner({ value }: { value: string | string[] | undefined }) {
  const info = typeof value === "string" ? PAYMENT_BANNERS[value] : undefined;
  return info ? <Alert tone={info.tone}>{info.text}</Alert> : null;
}

function ProofImage({ url, alt }: { url: string | undefined; alt: string }) {
  if (!url) return <p className="text-sm text-muted">Screenshot unavailable.</p>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-block">
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
      <img src={url} alt={alt} className="max-h-72 rounded-xl border border-border object-contain" />
      <span className="mt-1 block text-xs text-primary hover:underline">Open full size</span>
    </a>
  );
}

// ---------------------------------------------------------------------------
// Player
// ---------------------------------------------------------------------------

export async function PlayerPaymentCard({ booking, now }: { booking: PlayerBooking; now: Date }) {
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const step = playerPaymentStep(status, booking.payment_method, booking.payment_status, booking.starts_at, now);
  if (step === "none") return null;
  const venue = booking.court.venue;
  const amount = peso(booking.total_amount);

  const [qrUrl, proofUrls] = await Promise.all([
    step === "send_proof" ? signVenueQrUrl(venue.qr_image_path) : Promise.resolve(null),
    step === "waiting" && booking.payment_proof_path ? signProofUrls([booking.payment_proof_path]) : Promise.resolve({} as Record<string, string>),
  ]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Payment</h2>
        {status !== "pending" &&
          (booking.payment_status === "unpaid" && new Date(booking.starts_at) > now ? (
            <Badge>Pay after your game</Badge>
          ) : (
            <PaymentStatusBadge status={booking.payment_status} />
          ))}
      </div>
      <p className="text-sm">
        {PAYMENT_METHOD_LABELS[booking.payment_method]} · <span className="font-semibold">{amount}</span>
      </p>

      {booking.is_no_show && (
        <Alert tone="warning">
          The venue marked this booking as a no-show. If that&apos;s wrong, please contact them
          {venue.contact_number ? ` at ${formatPhMobile(venue.contact_number)}` : ""}.
        </Alert>
      )}

      {step === "after_game" && (
        <p className="text-sm text-muted">
          {booking.payment_method === "gcash_qr"
            ? "You pay after your game. The venue's GCash details will show here once your booking starts."
            : "Pay the venue in cash after your game."}
        </p>
      )}

      {step === "pay_at_venue" && (
        <p className="text-sm text-muted">Pay the venue in cash. They&apos;ll mark it paid here once they receive it.</p>
      )}

      {step === "send_proof" && (
        <div className="space-y-4">
          {booking.payment_note && (
            <Alert tone="error">
              <p className="font-semibold">The venue couldn&apos;t confirm your last payment.</p>
              <p className="mt-1">{booking.payment_note}</p>
            </Alert>
          )}
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>
              Send <span className="font-semibold">{amount}</span> to the venue&apos;s GCash below.
            </li>
            <li>Take a screenshot of the receipt.</li>
            <li>Upload it with the reference number.</li>
          </ol>
          {venue.gcash_number || qrUrl ? (
            <div className="flex flex-wrap items-start gap-4 rounded-xl bg-primary-light/50 p-4">
              {qrUrl && (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                  <img src={qrUrl} alt={`GCash QR code for ${venue.name}`} className="h-44 w-44 rounded-xl border border-border bg-surface object-contain" />
                  {/* GCash can't scan this phone's own screen, so it can be saved and opened from the gallery. */}
                  <LinkButton external href={`${qrUrl}&download=gcash-qr`} variant="secondary" fullWidth>
                    Save QR
                  </LinkButton>
                </div>
              )}
              <dl className="space-y-2 text-sm">
                {venue.gcash_name && (
                  <div>
                    <dt className="text-xs text-muted">GCash name</dt>
                    <dd className="font-semibold">{venue.gcash_name}</dd>
                  </div>
                )}
                {venue.gcash_number && (
                  <div>
                    <dt className="text-xs text-muted">GCash number</dt>
                    <dd className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-semibold tracking-wide">{formatPhMobile(venue.gcash_number)}</span>
                      <CopyButton value={venue.gcash_number} label="Copy number" />
                    </dd>
                  </div>
                )}
                <div>
                  <dt className="text-xs text-muted">Amount</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{amount}</span>
                    <CopyButton value={String(booking.total_amount)} label="Copy amount" />
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <Alert tone="warning">
              The venue hasn&apos;t added GCash details yet. Ask them how to pay
              {venue.contact_number ? ` at ${formatPhMobile(venue.contact_number)}` : ""}, then upload your proof here.
            </Alert>
          )}
          <PaymentProofForm bookingId={booking.id} />
        </div>
      )}

      {step === "waiting" && (
        <div className="space-y-3 text-sm">
          <p>
            You sent proof
            {booking.payment_submitted_at && ` on ${formatManila(booking.payment_submitted_at, "MMM d, h:mm a")}`}. The venue
            will check it and confirm.
          </p>
          {booking.payment_reference && (
            <p>
              Reference: <span className="font-mono font-semibold">{booking.payment_reference}</span>
            </p>
          )}
          {booking.payment_proof_path && <ProofImage url={proofUrls[booking.payment_proof_path]} alt="Your payment screenshot" />}
          <p className="text-muted">
            Sent the wrong screenshot? Ask the venue
            {venue.contact_number ? ` at ${formatPhMobile(venue.contact_number)}` : ""} to reject it, then send it again.
          </p>
        </div>
      )}

      {step === "paid" && (
        <p className="text-sm">
          Paid{booking.paid_confirmed_at && ` · confirmed by the venue on ${formatManila(booking.paid_confirmed_at, "MMM d, h:mm a")}`}.
          Thanks!
        </p>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Owner
// ---------------------------------------------------------------------------

/**
 * Payment state and actions for one booking (owner). `compact` is the list
 * version used on the Payments page.
 */
export async function OwnerPaymentPanel({
  booking,
  now,
  returnTo,
  proofUrl,
}: {
  booking: OwnerBooking;
  now: Date;
  returnTo: string;
  /** Pre-signed proof URL (lists sign in bulk); signed here when omitted. */
  proofUrl?: string;
}) {
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  if (status !== "accepted" && status !== "auto_accepted") return null;
  if (booking.payment_status === "not_applicable") return null;
  const ended = new Date(booking.ends_at) <= now;
  const hasProof = booking.payment_status === "proof_submitted";
  const url =
    proofUrl ??
    (hasProof && booking.payment_proof_path ? (await signProofUrls([booking.payment_proof_path]))[booking.payment_proof_path] : undefined);

  return (
    <div className="space-y-3">
      {hasProof && (
        <div className="space-y-2 rounded-xl bg-openplay-soft/60 p-4 text-sm">
          <p className="font-semibold">
            Proof sent{booking.payment_submitted_at && ` ${formatManila(booking.payment_submitted_at, "MMM d, h:mm a")}`}
          </p>
          {booking.payment_reference && (
            <p>
              Reference: <span className="font-mono font-semibold">{booking.payment_reference}</span>
            </p>
          )}
          {booking.payment_proof_path && <ProofImage url={url} alt="Player's payment screenshot" />}
          <p className="text-muted">Check that {peso(booking.total_amount)} reached your GCash with this reference, then confirm.</p>
        </div>
      )}
      {booking.payment_status === "unpaid" && booking.payment_note && (
        <p className="text-sm text-muted">You rejected the last proof: {booking.payment_note}</p>
      )}
      {booking.payment_status === "paid" && booking.paid_confirmed_at && (
        <p className="text-sm text-muted">Paid · confirmed {formatManila(booking.paid_confirmed_at, "MMM d, h:mm a")}</p>
      )}
      {booking.payment_status === "paid" && <UnmarkPaidForm id={booking.id} returnTo={returnTo} />}
      {booking.payment_status !== "paid" && <OwnerPaymentActions id={booking.id} hasProof={hasProof} returnTo={returnTo} amount={peso(booking.total_amount)} />}
      {ended && !hasProof && (booking.payment_status !== "paid" || booking.is_no_show) && (
        <div className="border-t border-border pt-3">
          {booking.is_no_show && <p className="mb-2 text-sm font-semibold text-error">Marked as a no-show.</p>}
          <NoShowForm id={booking.id} isNoShow={booking.is_no_show} returnTo={returnTo} />
        </div>
      )}
    </div>
  );
}
