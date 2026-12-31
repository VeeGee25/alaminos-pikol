import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { LinkButton } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { PHOTOS } from "@/lib/photos";

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="on-dark relative overflow-hidden bg-primary-dark">
      <div className="absolute inset-0 z-0">
        <Photo photo={PHOTOS.hundredIslands} sizes="100vw" className="object-[center_62%]" />
        {/* Darken the photo so the centred text stays readable. */}
        <div className="absolute inset-0 bg-primary-deep/55" />
      </div>
      <Reveal>
      <Container className="relative z-[2] py-16 text-center text-on-primary md:py-20">
        <div className="mx-auto max-w-xl [text-shadow:0_1px_12px_rgb(0_0_0/0.35)]">
          <h2 id="cta-title" className="text-balance text-4xl font-extrabold tracking-tight md:text-5xl">
            Play, explore, and enjoy Alaminos.
          </h2>
          <p className="mt-4 text-pretty text-base text-on-primary/90 md:text-lg">
            Book a court, gather your crew, and make every game part of your Alaminos experience.
          </p>
          <LinkButton href="/search" variant="accent" size="lg" className="mt-6 [text-shadow:none]">
            Find a court
          </LinkButton>
        </div>
      </Container>
      </Reveal>
    </section>
  );
}
