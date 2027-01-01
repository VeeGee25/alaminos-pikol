"use client";

import { useId, useState } from "react";
import { UnsavedGuard } from "@/components/owner/UnsavedGuard";
import { updateProfile, type FormState } from "@/lib/auth/actions";
import { shrinkImage } from "@/lib/shrink-image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_MAX_BYTES, AVATAR_TYPES, profileSchema } from "@/lib/validators/profile";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormError } from "@/components/ui/FormError";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { useLiveErrors } from "@/lib/hooks/useLiveErrors";
import { useSafeActionState } from "@/lib/hooks/useSafeActionState";

interface Props {
  mode: "onboarding" | "settings";
  next?: string;
  /** Settings inside the owner dashboard. */
  owner?: boolean;
  userId: string;
  defaults: { full_name: string; mobile_number: string; avatar_url: string };
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export function ProfileForm({ mode, next = "/", owner = false, userId, defaults }: Props) {
  const [result, action] = useSafeActionState<FormState>(updateProfile, {});
  const [state, check] = useLiveErrors(profileSchema, result);
  const [avatarUrl, setAvatarUrl] = useState(defaults.avatar_url);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileId = useId();
  const values = state.values ?? defaults;
  // "Profile saved." goes away once something is changed again.
  const [edited, setEdited] = useState(false);
  const [seenResult, setSeenResult] = useState(result);
  if (seenResult !== result) {
    setSeenResult(result);
    setEdited(false);
  }
  // The photo is only kept once the form is saved.
  const photoUnsaved = mode === "settings" && avatarUrl !== defaults.avatar_url;

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setUploadError(null);
    if (!(AVATAR_TYPES as readonly string[]).includes(picked.type)) {
      setUploadError("Use a JPG, PNG or WebP image.");
      return;
    }
    setUploading(true);
    try {
      const file = await shrinkImage(picked, { maxDimension: 512, above: 200 * 1024 });
      if (file.size > AVATAR_MAX_BYTES) {
        setUploadError("Image must be 2 MB or smaller.");
        return;
      }
      const supabase = createClient();
      const path = `${userId}/avatar-${Date.now()}.${EXT[file.type]}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
      });
      if (error) throw error;
      setAvatarUrl(supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl);
    } catch {
      setUploadError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      onChange={(e) => {
        setEdited(true);
        check(e);
      }}
      action={action}
      className="space-y-5"
      noValidate
    >
      {mode === "settings" && <UnsavedGuard />}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="avatar_url" value={avatarUrl} />

      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.message && !edited && !photoUnsaved && <Alert tone="success">{state.message}</Alert>}

      <Field
        name="full_name"
        label="Full name"
        autoComplete="name"
        required
        defaultValue={values.full_name}
        errors={state.fieldErrors?.full_name}
      />
      <Field
        name="mobile_number"
        label="Mobile number"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0917 123 4567"
        required
        defaultValue={values.mobile_number}
        hint={
          owner
            ? "We use this to reach you about your venues. Philippine mobile numbers only."
            : next.startsWith("/owner")
            ? "We use this to reach you about your application. Philippine mobile numbers only."
            : "Court owners use this to contact you about bookings. Philippine mobile numbers only."
        }
        errors={state.fieldErrors?.mobile_number}
      />

      <div className="flex items-center gap-4">
        <Avatar src={avatarUrl || null} name={values.full_name} size="lg" />
        <div className="space-y-2">
          <p className="text-sm font-medium">Profile photo <span className="font-normal text-muted">(optional)</span></p>
          <div className="flex flex-wrap gap-2">
            <label
              htmlFor={fileId}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-primary-light focus-within:outline focus-within:outline-3 focus-within:outline-primary"
            >
              {uploading ? "Uploading…" : avatarUrl ? "Change photo" : "Upload photo"}
              <input
                id={fileId}
                type="file"
                accept={AVATAR_TYPES.join(",")}
                className="sr-only"
                onChange={onFileChange}
                disabled={uploading}
              />
            </label>
            {avatarUrl && (
              <Button variant="ghost" onClick={() => setAvatarUrl("")} disabled={uploading}>
                Remove
              </Button>
            )}
          </div>
          <FormError message={uploadError ?? state.fieldErrors?.avatar_url?.[0]} />
          {photoUnsaved && (
            <p data-unsaved role="status" className="text-sm font-medium text-pending">
              Photo not saved yet. Choose Save changes.
            </p>
          )}
        </div>
      </div>

      <SubmitButton size="lg" fullWidth disabled={uploading} pendingText="Saving…">
        {mode === "onboarding" ? "Save and continue" : "Save changes"}
      </SubmitButton>
    </form>
  );
}
