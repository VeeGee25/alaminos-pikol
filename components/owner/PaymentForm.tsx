"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/lib/auth/actions";
import { keepInput, reachServer } from "@/lib/reach-server";
import { MarkSaved } from "@/components/owner/UnsavedGuard";
import { updateVenuePayment } from "@/lib/owner/actions";
import { formatPhMobile } from "@/lib/validators/profile";
import { createClient } from "@/lib/supabase/client";
import { BUCKETS } from "@/lib/storage";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormMessages } from "@/components/ui/FormMessages";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { FileUpload } from "./FileUpload";
import { venuePaymentSchema } from "@/lib/validators/venue";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";

export function PaymentForm({
  venueId,
  defaults,
  qrUrl,
}: {
  venueId: string;
  defaults: { gcash_name: string; gcash_number: string; qr_image_path: string };
  qrUrl: string | null;
}) {
  const [result, action] = useActionState<FormState, FormData>((prev, fd) => reachServer(() => updateVenuePayment(prev, fd), {}), {});
  const [state, check] = useLiveErrors(venuePaymentSchema, result);
  const [qr, setQr] = useState<{ path: string; url: string | null }>({ path: defaults.qr_image_path, url: qrUrl });
  const v = state.values;

  async function onUploaded(path: string) {
    const { data } = await createClient().storage.from(BUCKETS.paymentQr).createSignedUrl(path, 3600);
    setQr({ path, url: data?.signedUrl ?? null });
  }

  return (
    <form onChange={check} onReset={keepInput} action={action} className="space-y-5" noValidate>
      <MarkSaved state={result} />
      <FormMessages state={state} />
      <input type="hidden" name="venue_id" value={venueId} />
      <input type="hidden" name="qr_image_path" value={qr.path} />
      <p className="text-pretty text-sm text-muted">
        Players pay you directly by GCash, then upload proof in the app. Only signed-in players see these details.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          name="gcash_name"
          label="GCash account name"
          defaultValue={v?.gcash_name ?? defaults.gcash_name}
          errors={state.fieldErrors?.gcash_name}
        />
        <Field
          name="gcash_number"
          label="GCash number"
          type="tel"
          inputMode="tel"
          placeholder="0917 123 4567"
          defaultValue={v?.gcash_number ?? formatPhMobile(defaults.gcash_number)}
          errors={state.fieldErrors?.gcash_number}
        />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">
          GCash QR code <span className="font-normal text-muted">(optional)</span>
        </p>
        {qr.path ? (
          <div className="flex flex-wrap items-end gap-4">
            {qr.url ? (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
              <img src={qr.url} alt="Your GCash QR code" className="h-40 w-40 rounded-xl border border-border object-contain" />
            ) : (
              <p className="text-sm">QR image attached.</p>
            )}
            <Button variant="ghost" onClick={() => setQr({ path: "", url: null })}>
              Remove QR
            </Button>
          </div>
        ) : (
          <FileUpload
            bucket={BUCKETS.paymentQr}
            folder={venueId}
            label="Upload GCash QR image"
            buttonText="Upload QR image"
            onUploaded={onUploaded}
          />
        )}
      </div>
      <SubmitButton pendingText="Saving…">Save payment details</SubmitButton>
    </form>
  );
}
