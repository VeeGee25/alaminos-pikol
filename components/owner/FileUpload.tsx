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

const NAMES: Record<string, string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "application/pdf": "PDF",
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
  onBusyChange,
  maxFiles = 1,
}: {
  bucket: string;
  folder: string;
  label: string;
  buttonText: string;
  types?: string[];
  maxBytes?: number;
  onUploaded: (path: string, file: File) => void | Promise<void>;
  disabled?: boolean;
  /** So a form can hold its submit until the file is in. */
  onBusyChange?: (busy: boolean) => void;
  /** Above 1, several files can be picked at once; they upload one after another. */
  maxFiles?: number;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  /** Uploads one file. Returns what went wrong, or null. */
  async function send(picked: File): Promise<string | null> {
    if (!types.includes(picked.type)) {
      const names = types.map((t) => NAMES[t] ?? t);
      return `Use a ${names.slice(0, -1).join(", ")} or ${names.at(-1)} file.`;
    }
    try {
      const file = types.includes("image/jpeg") ? await shrinkImage(picked) : picked;
      if (file.size > maxBytes) return `File must be ${Math.round(maxBytes / 1024 / 1024)} MB or smaller.`;
      const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXT[file.type] ?? "bin"}`;
      const { error: upErr } = await createClient().storage.from(bucket).upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;
      await onUploaded(path, file);
      return null;
    } catch {
      return "Upload failed. Please try again.";
    }
  }

  async function onChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    const files = picked.slice(0, maxFiles);
    const failures: string[] = [];
    for (const [i, file] of files.entries()) {
      if (files.length > 1) setProgress(` ${i + 1} of ${files.length}`);
      const failure = await send(file);
      if (failure) failures.push(files.length > 1 ? `${file.name}: ${failure}` : failure);
    }
    if (picked.length > files.length)
      failures.push(`Only ${files.length} more ${files.length === 1 ? "fits" : "fit"}, so the rest were skipped.`);
    setError(failures.join(" ") || null);
    setProgress("");
    setBusy(false);
    onBusyChange?.(false);
  }

  return (
    <div>
      <label
        htmlFor={id}
        aria-label={label}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-primary-light focus-within:outline focus-within:outline-3 focus-within:outline-primary"
      >
        {busy ? `Uploading${progress}…` : buttonText}
        <input
          id={id}
          type="file"
          accept={types.join(",")}
          multiple={maxFiles > 1}
          className="sr-only"
          onChange={onChange}
          disabled={busy || disabled}
        />
      </label>
      <FormError message={error} />
    </div>
  );
}
