import { Container } from "@/components/layout/Container";
import { BookingPreview } from "./BookingPreview";
import { HeroSearch } from "./HeroSearch";

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-primary-light/70 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-1/3 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
      <Container className="relative grid items-center gap-12 py-12 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div className="space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/10 bg-primary-light px-3 py-1 text-xs font-semibold text-primary">
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
            </span>
            Tara, pikol tayo!
          </p>
          <h1 id="hero-title" className="text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
            Every court in Alaminos, <span className="text-primary">one tap away.</span>
          </h1>
          <p className="max-w-md text-base text-muted md:text-lg">
            See live availability for pickleball courts across Alaminos City, book your hour, and pay after you play.
          </p>
          <HeroSearch />
          <p className="text-xs text-muted">Free account needed to book · Pay by GCash or at the venue after your game</p>
        </div>
        <BookingPreview />
      </Container>
    </section>
  );
}
