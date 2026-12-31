import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ChatGptPrompt } from "@/components/admin/ChatGptPrompt";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { EditorSection } from "@/components/owner/EditorSection";
import { PageHeader } from "@/components/owner/PageHeader";
import { SheetSync } from "@/components/owner/SheetSync";
import { Alert } from "@/components/ui/Alert";
import { CopyEmail } from "@/components/ui/CopyEmail";
import { requireRole } from "@/lib/auth/guards";
import { serviceAccount } from "@/lib/sheets/google";
import { ADMIN_SHEET_EMAIL, chatGptPrompt } from "@/lib/sheets/prompt";
import { getSheetLink } from "@/lib/sheets/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Google Sheet · Admin" };
export const maxDuration = 120;

async function AdminSheetContent({ params }: PageProps<"/admin/venues/[id]/sheet">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  await requireRole("admin", `/admin/venues/${id}/sheet`);

  const supabase = await createClient();
  const { data: venue } = await supabase
    .from("venues")
    .select("id, name, owner:profiles!venues_owner_id_fkey(full_name), courts(name, created_at)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!venue) notFound();

  const account = serviceAccount();
  const link = account ? await getSheetLink(venue.id) : null;
  const courts = [...venue.courts].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((c) => c.name);
  const sheetUrl = link ? `https://docs.google.com/spreadsheets/d/${link.spreadsheetId}/edit` : "";

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        title={<span className="text-balance">Google Sheet · {venue.name}</span>}
        description={venue.owner?.full_name ? `Owner: ${venue.owner.full_name}` : undefined}
        back={{ href: `/admin/venues/${venue.id}`, label: venue.name }}
      />
      {!account ? (
        <Alert tone="error">Google Sheets isn&apos;t set up on this site yet (GOOGLE_SERVICE_ACCOUNT_KEY).</Alert>
      ) : (
        <>
          <EditorSection id="connect" icon="layers" title="1. Connect the owner's sheet" description="The app and the sheet stay in step both ways once it's connected.">
            <div className="space-y-3">
              <p className="max-w-prose text-sm">
                Ask the owner to share their sheet as an <b>Editor</b> with both{" "}
                <CopyEmail email={account.client_email} /> (the app) and{" "}
                <CopyEmail email={ADMIN_SHEET_EMAIL} /> (so ChatGPT can fill it in). Then paste their link
                here.
              </p>
              <SheetSync venueId={venue.id} link={link} serviceEmail={account.client_email} audience="admin" />
            </div>
          </EditorSection>

          {link?.verified && (
            <EditorSection
              id="fill"
              icon="layers"
              title="2. Fill the Reservations tab with ChatGPT"
              description="Paste this into ChatGPT with your Google connection on. When it's done, the app picks the rows up on its own."
            >
              <ChatGptPrompt prompt={chatGptPrompt(sheetUrl, courts)} />
              <p className="mt-3 max-w-prose text-sm text-muted">
                The app checks the sheet within seconds of an edit (or within 5 minutes at worst). Rows that clash or can&apos;t be
                read show in the Status column. Press <b>Sync now</b> above to check straight away.
              </p>
            </EditorSection>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminVenueSheetPage(props: PageProps<"/admin/venues/[id]/sheet">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminSheetContent {...props} />
    </Suspense>
  );
}
