import { Container } from "@/components/layout/Container";
import { HeroSearch } from "./HeroSearch";
import { ParallaxScene } from "./parallax/ParallaxScene";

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
        <div className="max-w-xl space-y-6 text-on-primary">
          <p className="inline-flex items-center gap-2 rounded-full border border-on-primary/20 bg-primary-deep/40 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full rounded-full bg-accent opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
            </span>
            Tara, pikol tayo!
          </p>
          <h1
            id="hero-title"
            className="text-4xl font-extrabold leading-[1.04] tracking-tight [text-shadow:0_2px_4px_rgb(0_0_0/0.35),0_2px_24px_rgb(0_0_0/0.5)] sm:text-5xl lg:text-6xl"
          >
            Every court in Alaminos, <span className="text-accent">one tap away.</span>
          </h1>
          <p className="max-w-md text-base text-on-primary/90 [text-shadow:0_1px_3px_rgb(0_0_0/0.5),0_1px_14px_rgb(0_0_0/0.6)] md:text-lg">
            See live availability for pickleball courts across Alaminos City, book your hour, and pay after you play.
          </p>
          <div className="text-text">
            <HeroSearch />
          </div>
          <p className="text-xs text-on-primary/80 [text-shadow:0_1px_3px_rgb(0_0_0/0.6),0_1px_10px_rgb(0_0_0/0.7)]">
            Free account needed to book · Pay by GCash or at the venue after your game
          </p>
        </div>
      </Container>
    </section>
  );
}
