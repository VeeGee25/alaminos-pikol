import Link from "next/link";
import { Icon } from "@/components/layout/Icon";
import { Card } from "@/components/ui/Card";

type Audience = "owner" | "admin";

const STATUSES: Array<[string, string]> = [
  ["Pending", "A player's booking request that you haven't accepted yet."],
  ["Booked", "A confirmed booking, or a reservation you typed in the sheet. The court is blocked in the app."],
  ["Cancelled", "An app booking that was cancelled or rejected. The row stays as a record."],
  ["Conflict", "The time is already taken by another booking. The earlier one stays; change or delete this row."],
  ["Error", "The row can't be read, and the reason is shown. Fix the cell and it's picked up again."],
  ["Closed", "A court closure covers this reservation. It's kept, so you can decide what to do."],
];

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent">
        {n}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold">{title}</p>
        <div className="space-y-1 text-sm text-muted">{children}</div>
      </div>
    </li>
  );
}

/**
 * A collapsed "How to" on the dashboards: connecting a Google Sheet so that
 * reservations flow both ways. Plain HTML (details), so it needs no script.
 */
export function SheetSyncGuide({ audience, serviceEmail }: { audience: Audience; serviceEmail: string | null }) {
  const email = serviceEmail ? (
    <span className="break-all font-semibold text-text">{serviceEmail}</span>
  ) : (
    "the service account email shown in the Google Sheet section"
  );

  return (
    <Card>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
            <Icon name="layers" className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">How to sync your Google Sheet</span>
            <span className="block text-sm text-muted">
              {audience === "owner"
                ? "Keep your reservations in a spreadsheet and in the app, always in step."
                : "What to tell court owners, and what to check when a sheet won't sync."}
            </span>
          </span>
          <Icon name="chevronDown" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>

        <div className="mt-5 space-y-6 border-t border-border pt-5">
          <p className="text-sm text-muted">
            A connected sheet works both ways. Bookings made in the app show up as rows in your sheet, and reservations you type
            into the sheet block those hours in the app, so nobody can book a time you already gave away.
            {audience === "admin" && " Each owner connects their own sheet from their venue page, so this is the guide to share with them."}
          </p>

          <section className="space-y-3">
            <h3 className="font-bold">Connect a sheet</h3>
            <ol className="space-y-4">
              <Step n={1} title="Open your venue's Google Sheet section">
                <p>
                  {audience === "owner" ? (
                    <>
                      Go to <Link href="/owner/venues" className="font-medium text-primary hover:underline">Venues</Link>, open your
                      venue and find <b>Google Sheet</b>.
                    </>
                  ) : (
                    <>The owner goes to <b>Venues</b>, opens the venue and finds <b>Google Sheet</b>.</>
                  )}{" "}
                  Add at least one court first.
                </p>
              </Step>
              <Step n={2} title="Share your sheet with us">
                <p>
                  Create a Google Sheet (or use one you have). Press <b>Share</b> and add {email} as an <b>Editor</b>. That is how
                  we read and write your sheet. We can&apos;t see anything else in your Google Drive.
                </p>
              </Step>
              <Step n={3} title="Paste the link and connect">
                <p>
                  Copy the sheet&apos;s address from your browser, paste it into <b>Sheet link</b> and press <b>Connect sheet</b>.
                </p>
              </Step>
              <Step n={4} title="Prove it's yours">
                <p>
                  The page shows a code like <span className="font-mono">PIKOL-1A2B3C</span>. In your sheet, add a new tab named exactly
                  that, then press <b>Verify</b>. The tab becomes your <b>Reservations</b> tab, with the columns already set up.
                </p>
              </Step>
              <Step n={5} title="Bring in what you already have">
                <p>
                  If you already have reservations in the sheet, press <b>Check the sheet</b> to preview them, then{" "}
                  <b>Import reservations</b>. Rows that clash, or can&apos;t be read, are skipped and explained in the Status column.
                </p>
              </Step>
            </ol>
          </section>

          <section className="space-y-3">
            <h3 className="font-bold">Adding reservations in the sheet</h3>
            <p className="text-sm text-muted">
              One reservation per row, in the <b>Reservations</b> tab. Fill in the first six columns; we fill in Status and the hidden
              ID.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-left text-sm">
                <thead className="text-xs uppercase text-muted">
                  <tr>
                    {["Date", "Start", "End", "Court", "Name", "Notes"].map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-border">
                    <td className="px-3 py-2">2027-01-31</td>
                    <td className="px-3 py-2">6:00 PM</td>
                    <td className="px-3 py-2">8:00 PM</td>
                    <td className="px-3 py-2">Court 1</td>
                    <td className="px-3 py-2">Rita</td>
                    <td className="px-3 py-2">Paid cash</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Times are whole hours (6:00 PM, not 6:30), between 1 and 12 hours long, in Philippine time.</li>
              <li>An End at or before the Start means the next day, so 10 PM to 2 AM works.</li>
              <li>Pick the court from the dropdown. A venue with one court can leave it empty.</li>
              <li>Use the date format shown (2027-01-31), or let Google turn it into a date for you.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h3 className="font-bold">How the sync works</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>
                Changes in the app reach the sheet within seconds. Changes you make in the sheet reach the app within about 5 minutes. For
                an instant update, press <b>Sync now</b> on the venue page.
              </li>
              <li>New rows reserve the hours. Edit a row to change that reservation, or delete the row to free the hours.</li>
              <li>
                Bookings from players are added as rows by the app. <b>Cancel them in the app</b>, so the player is told. If you edit or
                delete one of these rows in the sheet, it is put back.
              </li>
              <li>Sorting or filtering the sheet is fine. Please keep the tab name and the header row as they are.</li>
              <li>
                If many reservations disappear from the sheet at once, the sync stops and shows a message instead of deleting them. Restore
                the rows, or delete the reservations in the app.
              </li>
              <li>Reservations that are already in the past are left alone.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h3 className="font-bold">What the Status column means</h3>
            <dl className="divide-y divide-border rounded-xl border border-border text-sm">
              {STATUSES.map(([name, meaning]) => (
                <div key={name} className="grid gap-1 px-3 py-2 sm:grid-cols-[7rem_1fr]">
                  <dt className="font-semibold">{name}</dt>
                  <dd className="text-muted">{meaning}</dd>
                </div>
              ))}
            </dl>
          </section>

          {audience === "admin" ? (
            <section className="space-y-3">
              <h3 className="font-bold">If a sheet won&apos;t sync</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                <li>
                  Ask the owner to open the venue&apos;s <b>Google Sheet</b> section. It shows the last sync time and the latest error in
                  plain words.
                </li>
                <li>
                  &ldquo;We can&apos;t open that sheet&rdquo; means the sheet isn&apos;t shared with the service account as an Editor, or the
                  link is wrong.
                </li>
                <li>
                  Sheet edits arrive late or never, but <b>Sync now</b> works: the automatic ping isn&apos;t reaching the site. Check{" "}
                  <span className="font-mono">SHEET_SYNC_SECRET</span> in Vercel and the <span className="font-mono">sheet_sync_url</span> and{" "}
                  <span className="font-mono">sheet_sync_secret</span> entries in Supabase Vault (setup steps are in docs/SETUP.md).
                </li>
                <li>
                  Disconnecting a sheet lets the owner keep or remove the reservations that came from it. Bookings made in the app are
                  never affected.
                </li>
              </ul>
            </section>
          ) : (
            <section className="space-y-3">
              <h3 className="font-bold">If something looks wrong</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
                <li>Press <b>Sync now</b> on the venue page. It also shows when the last sync happened and any problem found.</li>
                <li>
                  &ldquo;We can&apos;t open that sheet&rdquo;: share the sheet with {email} as an <b>Editor</b>.
                </li>
                <li>A row marked Error or Conflict explains itself in the Status column. Fix it and it&apos;s picked up next time.</li>
              </ul>
            </section>
          )}
        </div>
      </details>
    </Card>
  );
}
