import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { buttonClasses } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { PHOTOS } from "@/lib/photos";

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="relative overflow-hidden bg-primary-dark">
      <div className="absolute inset-0 z-0">
        <Photo photo={PHOTOS.hundredIslands} sizes="100vw" className="object-[center_60%]" />
        {/* Darken the left side so the card text stays readable. */}
        <div className="absolute inset-0 bg-gradient-to-r from-primary-deep/70 via-primary-deep/25 to-transparent" />
      </div>
      <Container className="relative z-[2] py-24 md:py-32">
        <div className="max-w-lg rounded-[2rem] border border-on-primary/10 bg-primary-dark/85 p-8 text-on-primary shadow-2xl backdrop-blur-md md:p-10">
          <h2 id="cta-title" className="text-3xl font-extrabold tracking-tight md:text-4xl">
            Dink by the Hundred Islands.
          </h2>
          <p className="mt-3 text-on-primary/80">Made for players in Alaminos City. Find your court tonight.</p>
          <Link href="/search" className={buttonClasses({ variant: "accent", size: "lg", className: "mt-6" })}>
            Find a court
          </Link>
        </div>
      </Container>
    </section>
  );
}
