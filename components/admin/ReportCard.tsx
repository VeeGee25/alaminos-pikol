import Link from "next/link";
import { ScreenshotPreview } from "@/components/admin/ScreenshotPreview";
import { DeleteReportForm, ResolveReportForm } from "@/components/admin/ReportForms";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  bookingRef,
  canOpen,
  diagnosticsSummary,
  KIND_LABELS,
  linkParts,
  replyContacts,
  reportAge,
  reportDate,
  reportKind,
  reviewId,
  type ReportKind,
} from "@/lib/reports/inbox";
import type { ProblemReport } from "@/lib/reports/queries";
import { formatManila } from "@/lib/time";

const TONES: Record<ReportKind, "warning" | "accent" | "neutral"> = {
  booking: "warning",
  question: "accent",
  sheet: "accent",
  review: "neutral",
  problem: "neutral",
};

const inline = "break-all font-medium text-primary underline underline-offset-2";

export function ReportCard({
  report: r,
  resolved,
  view,
  now,
}: {
  report: ProblemReport;
  resolved: boolean;
  view: string;
  now: Date;
}) {
  const kind = reportKind(r);
  const who = r.reporter?.full_name ?? (r.user_id ? "Unnamed user" : "Visitor, not signed in");
  const sent = reportDate(r.created_at, now);
  const name = `${KIND_LABELS[kind].toLowerCase()} from ${who}, ${sent}`;
  const booking = bookingRef(r);
  const review = reviewId(r.description);
  const contact = replyContacts(r.description, r.reporter?.mobile_number);

  const steps: Array<{ href: string; label: string; icon: IconName; external?: boolean }> = [
    ...(booking ? [{ href: `/admin/bookings?q=${booking}`, label: "Open booking", icon: "calendar" as const }] : []),
    ...(review ? [{ href: `/admin/reviews#review-${review}`, label: "Open review", icon: "star" as const }] : []),
    ...(kind === "sheet" ? [{ href: r.page_path, label: "Set up sheet", icon: "arrowRight" as const }] : []),
    ...(contact.phone ? [{ href: `tel:${contact.phone}`, label: "Call", icon: "phone" as const, external: true }] : []),
    ...(contact.email ? [{ href: `mailto:${contact.email}`, label: "Email", icon: "mail" as const, external: true }] : []),
    ...(r.reporter?.full_name
      ? [{ href: `/admin/users?q=${encodeURIComponent(r.reporter.full_name)}`, label: "Find user", icon: "user" as const }]
      : []),
  ];

  return (
    <article aria-labelledby={`report-${r.id}`}>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <Badge tone={TONES[kind]}>{KIND_LABELS[kind]}</Badge>
          <span>
            <time dateTime={r.created_at}>{sent}</time>
            {resolved && r.resolved_at ? ` · Resolved ${reportDate(r.resolved_at, now)}` : ` · ${reportAge(r.created_at, now)}`}
          </span>
        </div>

        <div className="min-w-0">
          <h2 id={`report-${r.id}`} className="break-words text-sm font-semibold">
            {who}
          </h2>
          <p className="truncate text-xs text-muted" title={r.page_path}>
            On{" "}
            {canOpen(r.page_path) ? (
              <Link href={r.page_path} className="font-medium text-primary underline underline-offset-2">
                {r.page_path}
              </Link>
            ) : (
              r.page_path
            )}
          </p>
        </div>

        <p className="whitespace-pre-wrap break-words text-sm">
          {linkParts(r.description).map((part, i) =>
            part.href ? (
              <a key={i} href={part.href} className={inline} {...(part.href.startsWith("https:") && { target: "_blank", rel: "noopener noreferrer" })}>
                {part.text}
              </a>
            ) : (
              part.text
            ),
          )}
        </p>

        {r.screenshot_path &&
          (r.screenshotUrl ? (
            <ScreenshotPreview url={r.screenshotUrl} name={name} />
          ) : (
            <p className="text-sm text-muted">Screenshot couldn&apos;t load. Refresh to try again.</p>
          ))}

        {r.diagnostics && (
          <details className="group text-xs text-muted">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
              <Icon name="chevronDown" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
              Diagnostics: {diagnosticsSummary(r.diagnostics)}
            </summary>
            <div className="space-y-2">
              {r.diagnostics.errors.length > 0 && (
                <ul className="max-h-60 space-y-1 overflow-auto">
                  {r.diagnostics.errors.map((e, i) => (
                    <li key={i} className="break-words">
                      <span className="tabular-nums">{Date.parse(e.at) ? formatManila(e.at, "h:mm:ss a") : e.at}</span>{" "}
                      <span className="text-text">{e.message}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="break-words">
                Screen {r.diagnostics.screen}, window {r.diagnostics.viewport}, language {r.diagnostics.language}
                {r.diagnostics.errorId && `, error ID ${r.diagnostics.errorId}`}
                {r.app_version && `, app version ${r.app_version.slice(0, 7)}`}
              </p>
              <CopyButton label="Copy raw data" value={JSON.stringify({ appVersion: r.app_version, ...r.diagnostics }, null, 2)} />
            </div>
          </details>
        )}

        {steps.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {steps.map(({ href, label, icon, external }) => (
              <LinkButton key={label} href={href} external={external} variant="secondary" className="px-3" aria-label={`${label}: ${name}`}>
                <Icon name={icon} className="h-4 w-4" />
                {label}
              </LinkButton>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-start gap-2 border-t border-border pt-3">
          <ResolveReportForm
            id={r.id}
            resolve={!resolved}
            view={view}
            label={resolved ? "Reopen" : "Mark resolved"}
            pendingText="Saving…"
            name={name}
            variant={resolved ? "secondary" : "primary"}
          />
          <DeleteReportForm id={r.id} view={view} name={name} />
        </div>
      </Card>
    </article>
  );
}
