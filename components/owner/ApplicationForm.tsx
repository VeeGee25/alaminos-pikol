"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { submitOwnerApplication } from "@/lib/owner/applications";
import { BUCKETS } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextareaField } from "@/components/ui/Textarea";
import { FileUpload } from "./FileUpload";
import { ownerApplicationSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function ApplicationForm({ userId, defaults }: { userId: string; defaults: { contact_number: string } }) {
  const [result, action] = useActionState<FormState, FormData>(submitOwnerApplication, {});
  const [state, check] = useLiveErrors(ownerApplicationSchema, result);
  const [doc, setDoc] = useState<{ path: string; name: string } | null>(null);
  const v = state.values ?? {};

  return (
    <form onChange={check} action={action} className="space-y-5" noValidate>
      <FormMessages state={state} />
      <input type="hidden" name="document_path" value={doc?.path ?? ""} />
      <Field
        name="business_name"
        label="Business or venue name"
        required
        defaultValue={v.business_name}
        errors={state.fieldErrors?.business_name}
      />
      <Field
        name="contact_number"
        label="Contact number"
        type="tel"
        inputMode="tel"
        placeholder="0917 123 4567"
        required
        defaultValue={v.contact_number ?? defaults.contact_number}
        errors={state.fieldErrors?.contact_number}
      />
      <TextareaField
        name="venue_address"
        label="Venue address"
        rows={3}
        required
        placeholder="Street, barangay, Alaminos City"
        defaultValue={v.venue_address}
        errors={state.fieldErrors?.venue_address}
      />
      <div className="space-y-2">
        <p className="text-sm font-medium">
          Proof of business <span className="font-normal text-muted">(optional)</span>
        </p>
        <p className="text-xs text-muted">
          A business permit, DTI registration or a photo of the venue helps us approve you faster. JPG, PNG, WebP or
          PDF up to 5 MB. Only admins can see it.
        </p>
        {doc ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">✓ {doc.name}</span>
            <Button variant="ghost" onClick={() => setDoc(null)}>
              Remove
            </Button>
          </div>
        ) : (
          <FileUpload
            bucket={BUCKETS.ownerDocuments}
            folder={userId}
            label="Upload proof of business"
            buttonText="Upload document"
            types={["image/jpeg", "image/png", "image/webp", "application/pdf"]}
            onUploaded={(path, file) => setDoc({ path, name: file.name })}
          />
        )}
      </div>
      <SubmitButton size="lg" fullWidth pendingText="Sending…">
        Send application
      </SubmitButton>
    </form>
  );
}
