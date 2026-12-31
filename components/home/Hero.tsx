import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { HeroSearch } from "./HeroSearch";
import { ParallaxScene } from "./parallax/ParallaxScene";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="on-dark relative flex overflow-hidden bg-[#2b1a14] min-h-[calc(100svh-4rem-3.5rem-env(safe-area-inset-bottom))] md:min-h-[calc(100svh-4rem)]"
    >
      {/*
        Scene fills the whole hero behind the copy at every size (the solid
        colour above only shows for a moment while the layers load). The focus
        point keeps the paddle, ball and sun in frame at every aspect ratio.
      */}
      <div className="absolute inset-0 z-0 [--scene-fx:0.48] [--scene-fy:0.5] sm:[--scene-fx:0.55] lg:[--scene-fx:0.5] lg:[--scene-fy:0.5]">
        <ParallaxScene />
      </div>

      {/* Darkens the sky behind the copy, so it reads over the sun. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-[linear-gradient(to_bottom,rgb(15_32_20/0.72),rgb(15_32_20/0.55)_40%,transparent_66%)] lg:bg-[linear-gradient(to_right,rgb(15_32_20/0.72),rgb(15_32_20/0.5)_40%,transparent_65%)]"
      />

      <Container className="relative z-[2] flex flex-col justify-between gap-6 pb-5 pt-8 [@media(max-height:760px)]:gap-3 [@media(max-height:760px)]:pb-3 [@media(max-height:760px)]:pt-4 sm:gap-10 sm:pt-14 md:pb-32 lg:pb-[clamp(6rem,16svh,12rem)] lg:pt-[clamp(3rem,8svh,6rem)]">
        <div className="max-w-xl space-y-5 text-left text-on-primary [@media(max-height:760px)]:space-y-2">
          <h1
            id="hero-title"
            className="text-5xl font-extrabold leading-[1.02] tracking-tight [text-shadow:0_2px_4px_rgb(0_0_0/0.35),0_2px_24px_rgb(0_0_0/0.5)] sm:text-6xl lg:text-7xl [@media(max-height:760px)_and_(max-width:639px)]:text-4xl"
          >
            <span className="block text-balance">Every court in Alaminos,</span>
            <span className="block text-accent">one tap away.</span>
          </h1>
          <p className="max-w-md text-pretty text-base text-on-primary [text-shadow:0_1px_3px_rgb(0_0_0/0.5),0_1px_14px_rgb(0_0_0/0.6)] md:text-lg [@media(max-height:760px)]:text-sm">
            Discover, check availability, and book pickleball courts across Alaminos City — fast, easy, and hassle-free.
          </p>
        </div>

        {/* Room for the artwork only where the screen is tall enough to spare it. */}
        <div className="mt-auto pt-[clamp(0px,calc(100svh-44rem),10rem)] lg:pt-8">
          <HeroSearch />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-on-primary">
            <p className="rounded-full bg-primary-deep/70 px-3 py-1">Free to use. Pay after you play, GCash or cash.</p>
            <Link href="/owner/apply" className="inline-flex min-h-11 items-center font-semibold text-accent">
              <span className="rounded-full bg-primary-deep/70 px-3 py-1 underline underline-offset-2">List your court (sign in)</span>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}
