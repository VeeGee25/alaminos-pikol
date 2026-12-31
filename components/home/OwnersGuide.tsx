"use client";

import { useRef } from "react";
import { Icon, type IconName } from "@/components/layout/Icon";
import { Button, buttonClasses, LinkButton } from "@/components/ui/Button";
import { useLiquidGlass } from "@/components/ui/useLiquidGlass";

const BENEFITS: Array<{ icon: IconName; title: string; body: string }> = [
  {
    icon: "calendar",
    title: "Fewer messages to answer",
    body: "Players see your open hours and exact price, then send a request. Your calendar shows every booking with the player's name.",
  },
  {
    icon: "clock",
    title: "You stay in control",
    body: "Set your courts, hours, rates for each time of day and cancellation policy. Close a court for rain, maintenance or a private event and affected players are told why.",
  },
  {
    icon: "wallet",
    title: "Know who has paid",
    body: "Players pay after their game, by GCash with a receipt for you to check or in cash at your venue. Unpaid bookings and no-shows are tracked.",
  },
  {
    icon: "layers",
    title: "Your records in one place",
    body: "See your sales and download them as a spreadsheet. If you already keep reservations in a Google Sheet, you can bring them in.",
  },
];

const STEPS = [
  {
    title: "Apply",
    body: "Sign in and send your venue name, address and contact number. A business permit, DTI registration or venue photo is optional, but helps you get approved faster.",
  },
  { title: "Get approved", body: "An admin reviews your application, then you get your owner dashboard." },
  { title: "Set up your venue", body: "Add your courts, hours, rates, photos and GCash details." },
  {
    title: "Take bookings",
    body: "Accept or reject each request within 5 minutes. After that it's accepted automatically, so turn on notifications.",
  },
];

/** "How it works for owners" button that explains the app to court owners in a dialog. */
export function OwnersGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  const filter = useLiquidGlass(dialog);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        className={buttonClasses({ variant: "outline-light", size: "lg", className: "w-full justify-center text-center sm:w-80" })}
      >
        How it works for owners
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="owners-guide-title"
        // A click on the backdrop lands on the dialog element itself.
        onClick={(e) => e.target === e.currentTarget && close()}
        className="liquid-glass liquid-glass-dense m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100%-2rem))] overflow-hidden rounded-[2rem] p-0 text-text backdrop:bg-black/30 open:flex open:flex-col"
      >
        {filter}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border py-2 pl-5 pr-2">
          <h2 id="owners-guide-title" className="text-lg font-bold">
            Alaminos Pikol for court owners
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-border/50"
          >
            <Icon name="x" />
          </button>
        </div>

        <div className="min-h-0 space-y-6 overflow-y-auto overscroll-contain p-5">
          <p className="text-muted">
            Alaminos Pikol is where players in Alaminos City find and book pickleball courts. Listing your venue is free,
            and you manage it from your phone.
          </p>

          <section className="space-y-3">
            <h3 className="font-bold">What it does for you</h3>
            <ul className="space-y-4">
              {BENEFITS.map((b) => (
                <li key={b.title} className="flex gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary">
                    <Icon name={b.icon} className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold">{b.title}</p>
                    <p className="text-sm text-muted">{b.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3">
            <h3 className="font-bold">How to get started</h3>
            <ol className="space-y-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{s.title}</p>
                    <p className="text-sm text-muted">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t border-border p-3">
          <Button variant="secondary" onClick={close}>
            Close
          </Button>
          <LinkButton href="/owner/apply">Apply as a court owner</LinkButton>
        </div>
      </dialog>
    </>
  );
}
