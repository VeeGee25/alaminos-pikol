import { Container } from "@/components/layout/Container";
import { HeroSearch } from "./HeroSearch";
import { ParallaxScene } from "./parallax/ParallaxScene";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative flex overflow-hidden bg-[#2b1a14] min-h-[calc(100svh-4rem-3.5rem-env(safe-area-inset-bottom))] md:min-h-[calc(100svh-4rem)]"
    >
      {/*
        Scene fills the whole hero behind the copy at every size (the solid
        colour above only shows for a moment while the layers load). The focus
        point keeps the paddle, ball and sun in frame at every aspect ratio.
      */}
      <div className="absolute inset-0 z-0 [--scene-fx:0.7] [--scene-fy:0.5] sm:[--scene-fx:0.55] lg:[--scene-fx:0.5] lg:[--scene-fy:0.5]">
        <ParallaxScene />
      </div>

      <Container className="relative z-[2] flex flex-col justify-between gap-6 pb-5 pt-8 sm:gap-10 sm:pt-14 md:pb-32 lg:pb-[clamp(6rem,16svh,12rem)] lg:pt-[clamp(3rem,8svh,6rem)]">
        <div className="max-w-xl space-y-5 text-left text-on-primary">
          <h1
            id="hero-title"
            className="text-5xl font-extrabold leading-[1.02] tracking-tight [text-shadow:0_2px_4px_rgb(0_0_0/0.35),0_2px_24px_rgb(0_0_0/0.5)] sm:text-6xl lg:text-7xl"
          >
            <span className="block">Every court in Alaminos,</span>
            <span className="block text-accent">one tap away.</span>
          </h1>
          <p className="max-w-md text-base text-on-primary/90 [text-shadow:0_1px_3px_rgb(0_0_0/0.5),0_1px_14px_rgb(0_0_0/0.6)] md:text-lg">
            Discover, check availability, and book pickleball courts across Alaminos City — fast, easy, and hassle-free.
          </p>
        </div>

        <div className="mt-auto pt-[min(40vw,10rem)] lg:pt-8">
          <HeroSearch />
        </div>
      </Container>
    </section>
  );
}
