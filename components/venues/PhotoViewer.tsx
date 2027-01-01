"use client";

import { useRef } from "react";
import { Icon } from "@/components/layout/Icon";

/** "View photos" button that opens every venue photo in a dialog. */
export function PhotoViewer({ photos, venueName }: { photos: Array<{ id: string; url: string }>; venueName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="absolute bottom-1 right-1 inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface/90 px-3 text-sm font-semibold shadow-sm hover:bg-surface sm:bottom-4 sm:right-4"
      >
        <Icon name="image" className="h-5 w-5" />
        <span>
          <span className="max-md:sr-only">View </span>
          <span className="max-md:capitalize">photos</span>
        </span>
      </button>
      <dialog
        ref={dialog}
        aria-label={`Photos of ${venueName}`}
        // A click on the backdrop lands on the dialog element itself.
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="m-auto max-h-[90vh] w-[min(56rem,94vw)] rounded-card bg-surface p-0 text-text backdrop:bg-black/70"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2">
          <p className="truncate font-semibold">
            {venueName} · {photos.length} {photos.length === 1 ? "photo" : "photos"}
          </p>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close photos"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-primary-light"
          >
            <Icon name="x" />
          </button>
        </div>
        <ul className="space-y-3 p-3">
          {photos.map((p, i) => (
            <li key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static or storage-hosted venue photo */}
              <img src={p.url} alt={`${venueName} photo ${i + 1}`} loading="lazy" className="w-full rounded-xl" />
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
