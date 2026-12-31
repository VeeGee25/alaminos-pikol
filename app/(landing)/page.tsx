import { Suspense } from "react";
import { NextBooking } from "@/components/booking/NextBooking";
import { Hero } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { WhySection } from "@/components/home/WhySection";
import { CourtsShowcase } from "@/components/home/CourtsShowcase";
import { OpenPlaySection } from "@/components/home/OpenPlaySection";
import { MapTeaser } from "@/components/home/MapTeaser";
import { OwnersSection } from "@/components/home/OwnersSection";
import { FinalCta } from "@/components/home/FinalCta";
import { ScuffTrail } from "@/components/home/ScuffTrail";
import { PickleballScroll } from "@/components/home/pickleball/PickleballScroll";

export default function LandingPage() {
  return (
    // The ball layer sits above section backgrounds and below their content (z-[2]).
    <div className="relative isolate">
      <ScuffTrail />
      <PickleballScroll />
      <Suspense fallback={null}>
        <NextBooking />
      </Suspense>
      <Hero />
      <WhySection />
      <CourtsShowcase />
      <HowItWorks />
      <OpenPlaySection />
      <MapTeaser />
      <OwnersSection />
      <FinalCta />
    </div>
  );
}
