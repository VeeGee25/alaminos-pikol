"use client";

import { useState, useTransition } from "react";
import { addVenuePhoto, deleteVenuePhoto, moveVenuePhoto } from "@/lib/owner/actions";
import { BUCKETS, venuePhotoUrl } from "@/lib/storage";
import { reachServer } from "@/lib/reach-server";
import { Button } from "@/components/ui/Button";
import { DeleteButton } from "@/components/ui/DeleteButton";
import { FormError } from "@/components/ui/FormError";
import { FileUpload } from "./FileUpload";

const MAX = 12;

export function PhotoManager({ venueId, photos }: { venueId: string; photos: Array<{ id: string; path: string }> }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(fn: () => Promise<{ error?: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await reachServer(fn, {});
      if (res.error) setError(res.error);
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Up to {MAX} photos. The first photo is the cover on search results. JPG, PNG or WebP. Large photos are resized automatically.
      </p>
      {photos.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 min-[30rem]:grid-cols-2 sm:grid-cols-3" aria-busy={pending || undefined}>
          {photos.map((p, i) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="relative aspect-[4/3] bg-border/40">
                {/* eslint-disable-next-line @next/next/no-img-element -- storage-hosted user photo */}
                <img src={venuePhotoUrl(p.path)} alt={`Venue photo ${i + 1}`} className="absolute inset-0 h-full w-full object-cover" />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-on-primary">
                    Cover
                  </span>
                )}
                {i > 0 && (
                  <Button
                    variant="secondary"
                    className="absolute right-2 top-2 px-3"
                    aria-label={`Make photo ${i + 1} the cover`}
                    disabled={pending}
                    onClick={() => run(() => moveVenuePhoto(p.id, "first"))}
                  >
                    Make cover
                  </Button>
                )}
              </div>
              <div className="flex items-center justify-between gap-1 p-1">
                <div className="flex">
                  <Button
                    variant="ghost"
                    className="min-w-11 px-2"
                    aria-label={`Move photo ${i + 1} earlier`}
                    disabled={pending || i === 0}
                    onClick={() => run(() => moveVenuePhoto(p.id, "up"))}
                  >
                    ←
                  </Button>
                  <Button
                    variant="ghost"
                    className="min-w-11 px-2"
                    aria-label={`Move photo ${i + 1} later`}
                    disabled={pending || i === photos.length - 1}
                    onClick={() => run(() => moveVenuePhoto(p.id, "down"))}
                  >
                    →
                  </Button>
                </div>
                <DeleteButton
                  variant="ghost-danger"
                  className="px-3"
                  aria-label={`Delete photo ${i + 1}`}
                  disabled={pending}
                  confirmMessage="Delete this photo?"
                  onConfirm={() => run(() => deleteVenuePhoto(p.id))}
                >
                  Delete
                </DeleteButton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {photos.length < MAX && (
        <FileUpload
          bucket={BUCKETS.venuePhotos}
          folder={venueId}
          label="Add venue photos"
          maxFiles={MAX - photos.length}
          buttonText={pending ? "Saving…" : "Add photos"}
          disabled={pending}
          onUploaded={async (path) => {
            const res = await reachServer(() => addVenuePhoto(venueId, path), {});
            if (res.error) setError(res.error);
          }}
        />
      )}
      <FormError message={error} />
    </div>
  );
}
