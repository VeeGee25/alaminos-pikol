"use client";

import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import {
  connectSheet,
  convertSchedule,
  disconnectSheet,
  previewImport,
  runImport,
  syncNow,
  verifySheet,
  type SheetFormState,
} from "@/lib/sheets/actions";
import { formatManila } from "@/lib/time";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormMessages } from "@/components/ui/FormMessages";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";

export interface SheetLinkView {
  spreadsheetId: string;
  verified: boolean;
  code: string;
  lastSyncedAt: string | null;
  lastError: string | null;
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
}: {
  action: Action;
  venueId: string;
  label: string;
  busy: string;
  variant?: "secondary" | "danger";
  children?: ReactNode;
  onResult?: (state: SheetFormState) => ReactNode;
}) {
  const [state, run, pending] = useActionState<SheetFormState, FormData>(action, {});

  // Submitting through onSubmit keeps typed values when the action fails.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? busy : label}
      </Button>
      {!pending && onResult?.(state)}
    </form>
  );
}

function ImportPanel({ venueId }: { venueId: string }) {
  // Re-checking after an import replaces the old preview.
  const [imported, setImported] = useState(0);
  return (
    <div className="space-y-4">
      <ActionForm
        key={imported}
        action={previewImport}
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
          if (result.message) setImported((n) => n + 1);
          return result;
        }}
        venueId={venueId}
        label="Import reservations"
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
}: {
  venueId: string;
  link: SheetLinkView | null;
  serviceEmail: string;
  /** Where to also share the sheet if the owner wants us to fill it in for them. */
  helperEmail?: string;
}) {
  const share = (
    <>
      Share your sheet with <span className="break-all font-semibold">{serviceEmail}</span> as an <b>Editor</b>.
    </>
  );

  if (!link) {
    return (
      <div className="space-y-3">
        <p className="text-sm">{share} Then paste the sheet&apos;s link below. We create the Reservations tab for you.</p>
        {helperEmail && (
          <p className="text-sm text-muted">
            Want us to move your existing schedule into it for you? Also share the sheet with{" "}
            <span className="break-all font-semibold">{helperEmail}</span> as an Editor and tell us.
          </p>
        )}
        <ActionForm action={connectSheet} venueId={venueId} label="Connect sheet" busy="Connecting…">
          <div>
            <Label htmlFor="sheet-url">Sheet link</Label>
            <Input id="sheet-url" name="sheet_url" type="url" required placeholder="https://docs.google.com/spreadsheets/d/…" />
          </div>
        </ActionForm>
      </div>
    );
  }

  const sheetLink = (
    <a
      href={`https://docs.google.com/spreadsheets/d/${link.spreadsheetId}`}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-primary hover:underline"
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
            Put your reservations in the <b>Reservations</b> tab, one per row: Date, Start, End, Court, Name and Notes. New rows,
            edits and deletions you make there update your court calendar within a few minutes, and bookings made in the app appear
            in the sheet. Row status shows in the Status column. Cancel an app booking in the app, not in the sheet: editing or
            deleting its row there puts it back. Signed-in players see each name on the court calendar as you wrote it.
            {link.lastSyncedAt && <> Last synced {formatManila(link.lastSyncedAt, "MMM d, h:mm a")}.</>}
          </p>
          <ActionForm action={syncNow} venueId={venueId} label="Sync now" busy="Syncing…" variant="secondary" />
          {(
            <div className="space-y-2 rounded-xl border border-border p-4">
              <p className="text-sm font-semibold">Already keep your schedule in this sheet?</p>
              <p className="text-sm text-muted">
                We read your other tabs and add the bookings to the Reservations tab. Each tab needs a header row with a Date, a
                Start and End (or Time) and a Name column, and a Court column matching your courts. Bookings you already have
                there aren&apos;t added twice.
              </p>
              <ActionForm action={convertSchedule} venueId={venueId} label="Convert my existing schedule" busy="Reading your sheet…" variant="secondary" />
            </div>
          )}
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
        <summary className="cursor-pointer font-medium text-muted">Disconnect this sheet</summary>
        <div className="mt-3">
          <ActionForm action={disconnectSheet} venueId={venueId} label="Disconnect" busy="Disconnecting…" variant="danger">
            {link.verified && <Checkbox name="remove" label="Also remove the reservations imported from it" />}
          </ActionForm>
        </div>
      </details>
    </div>
  );
}
