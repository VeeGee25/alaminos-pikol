import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { NoShowForm, OwnerPaymentActions, PaymentProofForm, ReplaceProof, UnmarkPaidForm } from "@/components/payments/PaymentForms";
import type { OwnerBooking, PlayerBooking } from "@/lib/bookings/queries";
import {
  bookingName,
  cancelledWithMoney,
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

export function PaymentStatusBadge({ status, noShow }: { status: PaymentStatus; noShow?: boolean }) {
  if (noShow && status === "unpaid") return <Badge tone="error">No-show</Badge>;
  return <Badge tone={PAYMENT_STATUS_TONES[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

const PAYMENT_BANNERS: Record<string, { tone: "success" | "info"; text: string }> = {
  sent: { tone: "success", text: "Payment proof sent. The venue will check it and confirm." },
  confirmed: { tone: "success", text: "Payment confirmed. The player has been notified." },
  rejected: { tone: "info", text: "Sent back. The player has been asked to send it again." },
  no_show: { tone: "info", text: "Marked as a no-show." },
  no_show_undone: { tone: "info", text: "No-show removed." },
  unmarked: { tone: "info", text: "Marked as not paid, and the player has been told." },
  unmarked_review: { tone: "info", text: "Marked as not paid, and the player has been told. Their proof is back in To review." },
  changed: { tone: "info", text: "That booking changed before your action went through, so nothing was done. Check its status below." },
  not_sent: { tone: "info", text: "Your payment proof wasn't sent because this booking changed. Check its status below." },
};

/**
 * The result of a payment action. The address keeps `?payment=` while the
 * booking moves on, so with a `booking` it only shows while it's still true.
 */
export function PaymentBanner({
  value,
  booking,
  detail,
}: {
  value: string | string[] | undefined;
  /** Which booking it was, e.g. "₱450 from Juan", with a link back to it. */
  detail?: { label: string; href: string };
  booking?: { payment_status: PaymentStatus; is_no_show: boolean };
}) {
  const key = typeof value === "string" ? value : "";
  let info = PAYMENT_BANNERS[key];
  if (info && booking) {
    const status = booking.payment_status;
    const stillTrue: Record<string, boolean> = {
      sent: status === "proof_submitted",
      confirmed: status === "paid",
      rejected: status === "unpaid",
      unmarked: status !== "paid",
      unmarked_review: status !== "paid",
      no_show: booking.is_no_show,
      no_show_undone: !booking.is_no_show,
    };
    if (stillTrue[key] === false) return null;
    if (key === "unmarked" && status === "proof_submitted") {
      info = { tone: "info", text: "Marked as not paid. The payment proof is back for you to check." };
    }
  }
  return info ? (
    <Alert tone={key === "no_show" ? "neutral" : info.tone}>
      {info.text}
      {detail && (
        <Link href={detail.href} className="flex min-h-11 items-center font-semibold underline">
          {detail.label} · View or undo
        </Link>
      )}
    </Alert>
  ) : null;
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
  const venue = booking.court.venue;
  const amount = peso(booking.total_amount);

  if (cancelledWithMoney(status, booking.payment_status)) {
    const path = booking.payment_proof_path;
    const urls = path ? await signProofUrls([path]) : {};
    const paid = booking.payment_status === "paid";
    return (
      <Card className="space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Payment</h2>
          <PaymentStatusBadge status={booking.payment_status} />
        </div>
        <p className="text-pretty">
          {paid ? "You paid " : "You sent proof of "}
          <span className="font-semibold">{amount}</span> for this booking. To get your money back,{" "}
          {venue.contact_number ? "call the venue." : "ask at the venue."}
        </p>
        {booking.payment_reference && (
          <p>
            Reference: <span className="font-mono font-semibold">{booking.payment_reference}</span>
          </p>
        )}
        <PlayerNote note={booking.payment_player_note} label="Your note" />
        {path && <ProofImage url={urls[path]} alt="Your payment screenshot" />}
        {venue.contact_number && (
          <LinkButton external href={`tel:${venue.contact_number}`} variant="secondary">
            Call {formatPhMobile(venue.contact_number)}
          </LinkButton>
        )}
      </Card>
    );
  }
  if (step === "none") return null;
  // The app asks nothing of a no-show (see paymentOwed), so it shows no steps either.
  const excused = booking.is_no_show && booking.payment_status === "unpaid";

  const [qrUrl, proofUrls] = await Promise.all([
    step === "send_proof" ? signVenueQrUrl(venue.qr_image_path) : Promise.resolve(null),
    step === "waiting" && booking.payment_proof_path ? signProofUrls([booking.payment_proof_path]) : Promise.resolve({} as Record<string, string>),
  ]);

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Payment</h2>
        {status !== "pending" &&
          !excused &&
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

      {!excused && step === "after_game" && (
        <p className="text-sm text-muted">
          {booking.payment_method === "gcash_qr"
            ? "You pay after your game. The venue's GCash details will show here once your booking starts."
            : "Pay the venue in cash after your game."}
        </p>
      )}

      {!excused && step === "pay_at_venue" && (
        <p className="text-sm text-muted">Pay the venue in cash. They&apos;ll mark it paid here once they receive it.</p>
      )}

      {!excused && step === "send_proof" && (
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
            <li>Upload the screenshot below.</li>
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
          <PaymentProofForm bookingId={booking.id} note={booking.payment_player_note} />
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
          <PlayerNote note={booking.payment_player_note} label="Your note" />
          {booking.payment_proof_path && <ProofImage url={proofUrls[booking.payment_proof_path]} alt="Your payment screenshot" />}
          {/* Keyed so a replacement closes the form again. */}
          <ReplaceProof key={booking.payment_submitted_at} bookingId={booking.id} note={booking.payment_player_note} />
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

/** What the player wrote with their proof, such as pantry items. */
function PlayerNote({ note, label }: { note: string | null; label: string }) {
  if (!note) return null;
  return (
    <p className="whitespace-pre-line break-words">
      {label}: <span className="font-semibold">{note}</span>
    </p>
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
  if (cancelledWithMoney(status, booking.payment_status)) {
    const path = booking.payment_proof_path;
    const signed = proofUrl ?? (path ? (await signProofUrls([path]))[path] : undefined);
    const paid = booking.payment_status === "paid";
    return (
      <div className="space-y-2 text-sm">
        <p className="text-pretty font-semibold">
          {paid
            ? `${peso(booking.total_amount)} was recorded as paid before this booking was cancelled.`
            : `The player sent proof of ${peso(booking.total_amount)} before this booking was cancelled.`}
        </p>
        <p className="text-pretty text-muted">
          The app doesn&apos;t send or track refunds. If the money reached you, return it to the player.
        </p>
        {booking.payment_reference && (
          <p>
            Reference: <span className="font-mono font-semibold">{booking.payment_reference}</span>
          </p>
        )}
        <PlayerNote note={booking.payment_player_note} label="Player's note" />
        {path && <ProofImage url={signed} alt="Player's payment screenshot" />}
      </div>
    );
  }
  if (status !== "accepted" && status !== "auto_accepted") return null;
  if (booking.payment_status === "not_applicable") return null;
  const ended = new Date(booking.ends_at) <= now;
  const hasProof = booking.payment_status === "proof_submitted";
  const paid = booking.payment_status === "paid";
  // A rejected proof keeps its file but loses its sent date, so only the one being reviewed or confirmed shows.
  const showProof = hasProof || (paid && !!booking.payment_submitted_at);
  const path = showProof ? booking.payment_proof_path : null;
  const url = proofUrl ?? (path ? (await signProofUrls([path]))[path] : undefined);
  const amount = peso(booking.total_amount);
  const who = `${bookingName(booking)}, ${formatManila(booking.starts_at, "MMM d h:mm a")}`;
  const noShow = booking.is_no_show && !hasProof && !paid;

  return (
    <div className="space-y-3">
      {showProof && (
        <div className="flex gap-3 rounded-xl border border-border bg-background p-3 text-sm">
          {path &&
            (url ? (
              <a href={url} target="_blank" rel="noreferrer" className="shrink-0" aria-label={`View screenshot, ${who}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                <img src={url} alt="" className="h-24 w-20 rounded-lg border border-border bg-surface object-cover" />
                <span className="flex min-h-11 items-center justify-center text-xs font-semibold text-primary">View</span>
              </a>
            ) : (
              <p className="text-muted">Screenshot unavailable.</p>
            ))}
          <div className="min-w-0 space-y-2">
            <p className="font-semibold">
              Proof sent{booking.payment_submitted_at && ` ${formatManila(booking.payment_submitted_at, "MMM d, h:mm a")}`}
            </p>
            {booking.payment_reference && (
              <div className="flex flex-wrap items-center gap-2">
                <p>
                  Reference: <span className="break-all font-mono font-semibold">{booking.payment_reference}</span>
                </p>
                <CopyButton value={booking.payment_reference} label="Copy" />
              </div>
            )}
            <PlayerNote note={booking.payment_player_note} label="Player's note" />
            {hasProof && (
              <p className="text-muted">
                {booking.payment_reference
                  ? `Check that ${amount} reached your GCash with this reference, then confirm.`
                  : `Check that ${amount} reached your GCash, then confirm.`}
              </p>
            )}
          </div>
        </div>
      )}
      {booking.payment_status === "unpaid" && booking.payment_note && (
        <p className="text-sm text-muted">You sent back the last proof: {booking.payment_note}</p>
      )}
      {paid && booking.paid_confirmed_at && (
        <p className="text-sm text-muted">Paid · confirmed {formatManila(booking.paid_confirmed_at, "MMM d, h:mm a")}</p>
      )}
      {noShow && <p className="text-sm font-semibold text-error">Marked as a no-show.</p>}
      <div className="flex flex-wrap items-start gap-2">
        {paid && <UnmarkPaidForm id={booking.id} returnTo={returnTo} who={who} />}
        {!paid && !noShow && <OwnerPaymentActions id={booking.id} hasProof={hasProof} returnTo={returnTo} amount={amount} who={who} />}
        {ended && !hasProof && (!paid || booking.is_no_show) && (
          <NoShowForm id={booking.id} isNoShow={booking.is_no_show} returnTo={returnTo} amount={amount} who={who} />
        )}
      </div>
    </div>
  );
}
