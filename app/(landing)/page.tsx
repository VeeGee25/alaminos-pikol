import { Hero, HeroSearchBand } from "@/components/home/Hero";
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
      <Hero />
      <HeroSearchBand />
      <HowItWorks />
      <WhySection />
      <CourtsShowcase />
      <OpenPlaySection />
      <MapTeaser />
      <OwnersSection />
      <FinalCta />
    </div>
  );
}
