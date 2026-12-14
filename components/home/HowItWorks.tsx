import { io } from "next/cache";
import { Suspense } from "react";
import { Container } from "@/components/layout/Container";
import { Icon, type IconName } from "@/components/layout/Icon";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { getFeaturedCourts } from "@/lib/home/queries";
import { manilaDateString } from "@/lib/time";
import { BookingPreview } from "./BookingPreview";
import { LiveBookingPreview } from "./LiveBookingPreview";
import { SectionHeading } from "./SectionHeading";

const STEPS: Array<{ icon: IconName; title: string; body: string }> = [
  {
    icon: "calendar",
    title: "Pick a date and time",
    body: "See every open court in the city for the hours you want, with the exact price for each hour.",
  },
  {
    icon: "clock",
    title: "Request your slot",
    body: "Your slot is held while the owner confirms. No reply in 5 minutes? It's accepted automatically.",
  },
  {
    icon: "wallet",
    title: "Play, then pay",
    body: "Pay after your game by GCash or QR Ph and upload the receipt, or pay cash at the venue.",
  },
];

/** A real court's week when a venue is live; otherwise the illustration. */
async function BookingCard() {
  // Availability depends on the current time: render at request time.
  await io();
  const now = new Date();
  const featured = await getFeaturedCourts(now);
  return featured ? <LiveBookingPreview data={featured} /> : <BookingPreview today={manilaDateString(now)} />;
}

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative overflow-hidden border-y border-border/70 bg-surface py-20 md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute -left-20 top-40 h-80 w-80 rounded-full bg-leaf/35 blur-3xl" />
        <div className="absolute left-1/4 top-1/2 h-72 w-72 rounded-full bg-accent/45 blur-3xl" />
        <div className="absolute -bottom-20 left-10 h-80 w-80 rounded-full bg-sea-deep/45 blur-3xl" />
      </div>
      <Container className="relative z-[2] space-y-12">
        <SectionHeading id="how-title" eyebrow="How it works" title="From search to serve in three steps" />
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_minmax(0,26rem)] lg:gap-12">
          <ol className="grid gap-5 md:grid-cols-3 lg:grid-cols-1">
            {STEPS.map((step, i) => (
              <LiquidGlass
                as="li"
                key={step.title}
                className="group relative overflow-hidden rounded-card p-6 motion-safe:transition-transform motion-safe:hover:-translate-y-1"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 -top-6 text-[7rem] font-extrabold leading-none text-primary/[0.06]"
                >
                  {i + 1}
                </span>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-on-primary shadow-sm">
                  <Icon name={step.icon} />
                </span>
                <h3 className="mt-5 text-lg font-bold">
                  <span className="text-primary">{i + 1}.</span> {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </LiquidGlass>
            ))}
          </ol>
          <Suspense
            fallback={<div aria-hidden="true" className="mx-auto h-[34rem] w-full max-w-md animate-pulse rounded-card bg-border/40 lg:max-w-none" />}
          >
            <BookingCard />
          </Suspense>
        </div>
      </Container>
    </section>
  );
}
