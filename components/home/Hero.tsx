import { Container } from "@/components/layout/Container";
import { HeroSearch } from "./HeroSearch";
import { ParallaxScene } from "./parallax/ParallaxScene";

/**
 * The quick booking form, straddling the seam between the hero and the next
 * section: pulled up over the hero's bottom edge and down over the next
 * section's top padding.
 */
export function HeroSearchBand() {
  return (
    <div className="relative z-10 -mb-12 -mt-16 sm:-mb-14 sm:-mt-14">
      <Container>
        <div className="mx-auto max-w-3xl">
          <HeroSearch />
        </div>
      </Container>
    </div>
  );
}

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate flex overflow-hidden bg-[#2b1a14] lg:min-h-[calc(100svh-4rem)]"
    >
      {/*
        Scene fills the whole hero behind the copy at every size (the solid
        colour above only shows for a moment while the layers load). The focus
        point keeps the paddle, ball and sun in frame at every aspect ratio.
      */}
      <div className="absolute inset-0 -z-10 [--scene-fx:0.7] [--scene-fy:0.62] sm:[--scene-fx:0.55] lg:[--scene-fx:0.5] lg:[--scene-fy:0.64]">
        <ParallaxScene />
      </div>

      <Container className="relative pb-[min(72vw,20rem)] pt-10 sm:pt-14 lg:flex lg:flex-col lg:justify-start lg:pb-40 lg:pt-[clamp(3rem,8svh,6rem)]">
        <div className="mx-auto max-w-5xl space-y-6 text-center text-on-primary">
          <h1
            id="hero-title"
            className="text-5xl font-extrabold leading-[1.02] tracking-tight [text-shadow:0_2px_4px_rgb(0_0_0/0.35),0_2px_24px_rgb(0_0_0/0.5)] sm:text-6xl lg:text-7xl xl:text-8xl"
          >
            <span className="block">Every court in Alaminos,</span>
            <span className="block text-accent">one tap away</span>
          </h1>
          <p className="mx-auto max-w-md text-base text-on-primary/90 [text-shadow:0_1px_3px_rgb(0_0_0/0.5),0_1px_14px_rgb(0_0_0/0.6)] md:text-lg">
            See live availability for pickleball courts across Alaminos City, book your hour, and pay after you play.
          </p>
        </div>
      </Container>
    </section>
  );
}
