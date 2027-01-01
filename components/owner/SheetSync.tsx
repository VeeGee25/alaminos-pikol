"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import {
  connectSheet,
  disconnectSheet,
  previewImport,
  requestSheetImport,
  runImport,
  syncNow,
  verifySheet,
  type SheetFormState,
} from "@/lib/sheets/actions";
import { formatManila } from "@/lib/time";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { CopyEmail } from "@/components/ui/CopyEmail";
import { FormMessages } from "@/components/ui/FormMessages";
import { Field } from "@/components/ui/Field";
import { sheetLinkSchema } from "@/lib/validators/forms";

export interface SheetLinkView {
  spreadsheetId: string;
  verified: boolean;
  code: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  /** Sheet reservations still to come. */
  upcoming: number;
}

type Action = (prev: SheetFormState, fd: FormData) => Promise<SheetFormState>;

/** One button (plus any fields) that runs a sheet action for the venue. */
function ActionForm({
  action,
  venueId,
  label,
  busy,
  variant,
  children,
  onResult,
  confirm,
  disabled,
}: {
  action: Action;
  venueId: string;
  label: string;
  busy: string;
  variant?: "secondary" | "danger";
  children?: ReactNode;
  onResult?: (state: SheetFormState) => ReactNode;
  /** The question to ask before running, if this submission needs one. */
  confirm?: (data: FormData) => string | null;
  disabled?: boolean;
}) {
  const [state, run, pending] = useActionState<SheetFormState, FormData>(action, {});

  // Submitting through onSubmit keeps typed values when the action fails.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const question = confirm?.(data);
    if (question && !window.confirm(question)) return;
    startTransition(() => run(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      {children}
      <Button type="submit" variant={variant} disabled={pending || disabled}>
        {pending ? busy : label}
      </Button>
      {!pending && onResult?.(state)}
    </form>
  );
}

/** The sheet link, checked as it's typed or pasted. */
function SheetLinkField({ id = "sheet-url" }: { id?: string }) {
  const [error, setError] = useState<string>();
  return (
    <Field
      id={id}
      name="sheet_url"
      label="Sheet link"
      type="url"
      required
      placeholder="https://docs.google.com/spreadsheets/d/…"
      errors={error ? [error] : undefined}
      onChange={(e) => setError(sheetLinkSchema.safeParse({ sheet_url: e.target.value }).error?.issues[0]?.message)}
    />
  );
}

function ImportPanel({ venueId }: { venueId: string }) {
  // Re-checking after an import replaces the old preview.
  const [imported, setImported] = useState(0);
  // Import stays off until a check has shown there is something to import.
  const [ready, setReady] = useState(0);
  return (
    <div className="space-y-4">
      <ActionForm
        key={imported}
        action={async (prev, fd) => {
          const result = await previewImport(prev, fd);
          setReady(result.preview?.counts.new ?? 0);
          return result;
        }}
        venueId={venueId}
        label="Check the sheet"
        busy="Reading…"
        variant="secondary"
        onResult={({ preview }) =>
          preview && (
            <div className="space-y-3">
              <p className="text-sm">
                <span className="font-semibold">{preview.counts.new} to import</span> · {preview.counts.imported} already in ·{" "}
                {preview.counts.conflict} clashing · {preview.counts.error} unreadable
              </p>
              {preview.problems.length > 0 && (
                <ul className="max-h-48 space-y-1 overflow-auto rounded-xl border border-border p-3 text-sm">
                  {preview.problems.map((p) => (
                    <li key={p.rowNumber}>
                      <span className="font-semibold">Row {p.rowNumber}:</span> {p.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        }
      />
      <ActionForm
        action={async (prev, fd) => {
          const result = await runImport(prev, fd);
          if (result.message) {
            setImported((n) => n + 1);
            setReady(0);
          }
          return result;
        }}
        venueId={venueId}
        label={ready ? `Import ${ready} ${ready === 1 ? "reservation" : "reservations"}` : "Import reservations"}
        disabled={!ready}
        busy="Importing…"
      />
    </div>
  );
}

export function SheetSync({
  venueId,
  link,
  serviceEmail,
  helperEmail,
  audience = "owner",
}: {
  venueId: string;
  link: SheetLinkView | null;
  serviceEmail: string;
  /** Where to also share the sheet if the owner wants us to fill it in for them. */
  helperEmail?: string;
  audience?: "owner" | "admin";
}) {
  const share = (
    <>
      Share your sheet with <CopyEmail email={serviceEmail} /> as an <b>Editor</b>.
    </>
  );

  if (!link) {
    return (
      <div className="space-y-3">
        <p className="text-sm">{share} Then paste the sheet&apos;s link below and press Connect sheet. We add a Reservations tab for you.</p>
        <ActionForm action={connectSheet} venueId={venueId} label="Connect sheet" busy="Connecting…">
          <SheetLinkField />
        </ActionForm>
        {helperEmail && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary">
              Already have a schedule? We can move it in for you
            </summary>
            <div className="space-y-3 pt-2">
              <p className="text-sm text-muted">
                Share your sheet with <CopyEmail email={helperEmail} /> as an <b>Editor</b>, then send us its link.
              </p>
              <ActionForm action={requestSheetImport} venueId={venueId} label="Request import" busy="Sending…" variant="secondary">
                <SheetLinkField id="sheet-import-url" />
              </ActionForm>
            </div>
          </details>
        )}
      </div>
    );
  }

  const sheetLink = (
    <a
      href={`https://docs.google.com/spreadsheets/d/${link.spreadsheetId}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center font-medium text-primary hover:underline"
    >
      Open the sheet ↗
    </a>
  );

  return (
    <div className="space-y-4">
      {link.verified ? (
        <>
          <Alert tone="success">Sheet connected. {sheetLink}</Alert>
          {link.lastError && <Alert tone="error">{link.lastError}</Alert>}
          <p className="text-sm text-muted">
            In the <b>Reservations</b> tab, add one reservation per row: Date, Start, End, Court, Name and Notes. Changes reach the
            app within about 5 minutes. {audience === "admin" ? "App bookings are cancelled in the app, not in the sheet." : "Cancel app bookings here in the app, not in the sheet."} Signed-in players see each name on
            the court calendar as you wrote it.
            {link.lastSyncedAt && <> Last synced {formatManila(link.lastSyncedAt, "MMM d, h:mm a")}.</>}
          </p>
          <ActionForm action={syncNow} venueId={venueId} label="Sync now" busy="Syncing…" variant="secondary" />
          <ImportPanel venueId={venueId} />
        </>
      ) : (
        <>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>{share}</li>
            <li>
              In the sheet, add a new tab named <span className="font-mono font-semibold">{link.code}</span>. This shows the
              sheet is yours. {sheetLink}
            </li>
            <li>Press Verify. The tab becomes your Reservations tab.</li>
          </ol>
          <ActionForm action={verifySheet} venueId={venueId} label="Verify" busy="Checking…" />
        </>
      )}

      <details className="text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-muted">Disconnect this sheet</summary>
        <div className="mt-3">
          <ActionForm
            action={disconnectSheet}
            venueId={venueId}
            label="Disconnect"
            busy="Disconnecting…"
            variant="danger"
            confirm={(data) =>
              data.get("remove") === "on"
                ? `Disconnect and remove the reservations imported from this sheet? ${link.upcoming} upcoming ${link.upcoming === 1 ? "reservation" : "reservations"} came from the sheet, and removed hours become bookable again.`
                : "Disconnect this sheet? Reservations stay, but stop syncing."
            }
          >
            {link.verified && <Checkbox name="remove" label="Also remove the reservations imported from it" />}
          </ActionForm>
        </div>
      </details>
    </div>
  );
}
