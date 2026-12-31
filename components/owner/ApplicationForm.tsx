"use client";

import { useEffect, useRef, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { submitOwnerApplication } from "@/lib/owner/applications";
import { BUCKETS } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { draftKey } from "./ApplicationDraft";
import { FileUpload } from "./FileUpload";
import { ViewProof } from "./ProofDocument";
import { ownerApplicationSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

export interface ApplicationDefaults {
  business_name?: string;
  contact_number: string;
  venue_address?: string;
  document_path?: string | null;
}

interface Doc {
  path: string;
  name: string;
}

const TEXT_FIELDS = ["business_name", "contact_number", "venue_address"];
const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export function ApplicationForm({
  userId,
  defaults,
  editing = false,
}: {
  userId: string;
  defaults: ApplicationDefaults;
  /** Changing an application that is still waiting for review. */
  editing?: boolean;
}) {
  const [result, action] = useSafeActionState<FormState>(submitOwnerApplication, {});
  const [state, check] = useLiveErrors(ownerApplicationSchema, result);
  const [doc, setDoc] = useState<Doc | null>(
    defaults.document_path
      ? { path: defaults.document_path, name: `Your uploaded file (${defaults.document_path.split(".").pop()?.toUpperCase()})` }
      : null,
  );
  const [removed, setRemoved] = useState<Doc | null>(null);
  const [uploadedNow, setUploadedNow] = useState(false);
  const [uploading, setUploading] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const uploadArea = useRef<HTMLDivElement>(null);
  const v = state.values ?? {};

  // Remove takes its own button away, so put focus back on the upload control.
  useEffect(() => {
    if (!doc && removed) uploadArea.current?.querySelector("input")?.focus();
  }, [doc, removed]);

  // Bring back what was typed before a reload. Edits always start from what was sent.
  useEffect(() => {
    if (editing) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(draftKey(userId)) ?? "null");
      if (!saved) return;
      for (const name of TEXT_FIELDS) {
        const field = form.current?.elements.namedItem(name) as HTMLInputElement | null;
        if (field && typeof saved[name] === "string") field.value = saved[name];
      }
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage only exists in the browser
      if (saved.doc) setDoc(saved.doc);
    } catch {
      // A damaged draft is not worth keeping.
      sessionStorage.removeItem(draftKey(userId));
    }
  }, [editing, userId]);

  function saveDraft(nextDoc: Doc | null = doc) {
    if (editing || !form.current) return;
    const data = new FormData(form.current);
    const draft = Object.fromEntries(TEXT_FIELDS.map((name) => [name, data.get(name)]));
    sessionStorage.setItem(draftKey(userId), JSON.stringify({ ...draft, doc: nextDoc }));
  }

  function changeDoc(next: Doc | null) {
    setRemoved(next ? null : doc);
    setDoc(next);
    saveDraft(next);
  }

  const upload = (buttonText: string) => (
    <FileUpload
      bucket={BUCKETS.ownerDocuments}
      folder={userId}
      label={`${buttonText} of proof of business`}
      buttonText={buttonText}
      types={TYPES}
      onBusyChange={setUploading}
      onUploaded={(path, file) => {
        setUploadedNow(true);
        changeDoc({ path, name: file.name });
      }}
    />
  );

  return (
    <form
      ref={form}
      onChange={(e) => {
        check(e);
        saveDraft();
      }}
      action={action}
      className="space-y-5"
      noValidate
    >
      <FormMessages state={state} />
      {editing && <input type="hidden" name="editing" value="1" />}
      <input type="hidden" name="document_path" value={doc?.path ?? ""} />
      <Field
        name="business_name"
        label="Business or venue name"
        autoComplete="organization"
        required
        defaultValue={v.business_name ?? defaults.business_name}
        errors={state.fieldErrors?.business_name}
      />
      <Field
        name="contact_number"
        label="Mobile number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0917 123 4567"
        required
        defaultValue={v.contact_number ?? defaults.contact_number}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="venue_address"
        label="Venue address"
        rows={3}
        autoComplete="street-address"
        required
        placeholder="Street, barangay, Alaminos City"
        defaultValue={v.venue_address ?? defaults.venue_address}
        errors={state.fieldErrors?.venue_address}
      />
      <div ref={uploadArea} className="space-y-2">
        <p className="text-sm font-medium">
          Proof of business <span className="font-normal text-muted">(optional)</span>
        </p>
        <p className="text-xs text-muted">
          A business permit, DTI registration or a photo of the venue helps us approve you faster. JPG, PNG, WebP or
          PDF up to 5 MB. Only admins can see it.
        </p>
        <p role="status" className="sr-only">
          {uploading ? "Uploading…" : doc && uploadedNow ? `Uploaded ${doc.name}` : ""}
        </p>
        {doc ? (
          <div className="space-y-1 text-sm">
            <p className="break-all font-medium">✓ {doc.name}</p>
            <div className="flex flex-wrap items-center gap-3">
              <ViewProof path={doc.path} />
              {upload("Replace")}
              <Button variant="ghost" onClick={() => changeDoc(null)}>
                Remove
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {upload("Upload document")}
            {removed && (
              <Button variant="ghost" onClick={() => changeDoc(removed)}>
                Undo remove
              </Button>
            )}
          </div>
        )}
      </div>
      <SubmitButton size="lg" fullWidth disabled={uploading} pendingText="Sending…">
        {uploading ? "Waiting for the upload…" : editing ? "Save changes" : "Send application"}
      </SubmitButton>
    </form>
  );
}
