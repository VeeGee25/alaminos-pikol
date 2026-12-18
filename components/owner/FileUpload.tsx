"use client";

import { useId, useState } from "react";
import { shrinkImage } from "@/lib/shrink-image";
import { createClient } from "@/lib/supabase/client";
import { FormError } from "@/components/ui/FormError";

const DEFAULT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Uploads one file straight from the browser to a storage bucket folder and
 * reports the stored path. Storage RLS decides whether the user may write there.
 */
export function FileUpload({
  bucket,
  folder,
  label,
  buttonText,
  types = DEFAULT_TYPES,
  maxBytes = 5 * 1024 * 1024,
  onUploaded,
  disabled,
}: {
  bucket: string;
  folder: string;
  label: string;
  buttonText: string;
  types?: string[];
  maxBytes?: number;
  onUploaded: (path: string, file: File) => void | Promise<void>;
  disabled?: boolean;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setError(null);
    if (!types.includes(picked.type)) {
      setError(`Use a ${types.map((t) => EXT[t]?.toUpperCase() ?? t).join(", ")} file.`);
      return;
    }
    setBusy(true);
    try {
      const file = types.includes("image/jpeg") ? await shrinkImage(picked) : picked;
      if (file.size > maxBytes) {
        setError(`File must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.`);
        return;
      }
      const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXT[file.type] ?? "bin"}`;
      const { error: upErr } = await createClient().storage.from(bucket).upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;
      await onUploaded(path, file);
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <label
        htmlFor={id}
        aria-label={label}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-primary-light focus-within:outline focus-within:outline-3 focus-within:outline-primary"
      >
        {busy ? "Uploading…" : buttonText}
        <input
          id={id}
          type="file"
          accept={types.join(",")}
          className="sr-only"
          onChange={onChange}
          disabled={busy || disabled}
        />
      </label>
      <FormError message={error} />
    </div>
  );
}
