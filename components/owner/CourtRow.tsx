"use client";

import { useRef, type ReactNode } from "react";
import { Icon } from "@/components/layout/Icon";
import { CourtActiveForm, CourtDetailsForm, DeleteCourtForm } from "@/components/owner/CourtForms";

const square = "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface";

/** One court. The pencil opens a dialog to activate, edit or delete it. */
export function CourtRow({
  court,
  venueId,
  problems,
  children,
}: {
  court: { id: string; name: string; surface: string | null; is_indoor: boolean; has_lights: boolean; is_active: boolean };
  venueId: string;
  /** What stops the court from being activated yet. */
  problems: string[];
  /** The court's badges. */
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <li className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary sm:flex">
          <Icon name="court" className="h-8 w-8" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold">{court.name}</p>
          <div className="flex flex-wrap gap-1.5">{children}</div>
        </div>
        <button
          type="button"
          aria-label={`Edit ${court.name}`}
          aria-haspopup="dialog"
          onClick={() => dialog.current?.showModal()}
          className={`${square} text-primary hover:bg-primary-light`}
        >
          <Icon name="pencil" />
        </button>
      </div>
      <dialog
        ref={dialog}
        aria-label={`Edit ${court.name}`}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-border bg-surface p-5 text-text shadow-lg backdrop:bg-text/40"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Edit {court.name}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current?.close()}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-primary-light"
            >
              ✕
            </button>
          </div>
          <section className="space-y-2">
            <h3 className="font-semibold">Availability</h3>
            <CourtActiveForm courtId={court.id} active={court.is_active} problems={problems} />
          </section>
          <section className="space-y-2 border-t border-border pt-5">
            <h3 className="font-semibold">Court details</h3>
            <CourtDetailsForm court={court} />
          </section>
          <section className="space-y-2 border-t border-border pt-5">
            <h3 className="font-semibold">Delete court</h3>
            <DeleteCourtForm courtId={court.id} venueId={venueId} active={court.is_active} />
          </section>
        </div>
      </dialog>
    </li>
  );
}
