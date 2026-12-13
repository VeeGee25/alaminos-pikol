import { Hero, HeroSearchBand } from "@/components/home/Hero";
import { HowItWorks } from "@/components/home/HowItWorks";
import { CourtsShowcase } from "@/components/home/CourtsShowcase";
import { OpenPlaySection } from "@/components/home/OpenPlaySection";
import { MapTeaser } from "@/components/home/MapTeaser";
import { OwnersSection } from "@/components/home/OwnersSection";
import { FinalCta } from "@/components/home/FinalCta";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <HeroSearchBand />
      <HowItWorks />
      <CourtsShowcase />
      <OpenPlaySection />
      <MapTeaser />
      <OwnersSection />
      <FinalCta />
    </>
  );
}
