import { Container } from "@/components/layout/Container";
import { Icon, type IconName } from "@/components/layout/Icon";
import { LiquidGlass } from "@/components/ui/LiquidGlass";
import { PhoneMockup } from "./PhoneMockup";
import { Eyebrow } from "./SectionHeading";

const STEPS: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: "search", title: "Search a court", body: "Explore available pickleball courts in Alaminos." },
  { icon: "calendar", title: "Choose your schedule", body: "Pick a date and time that works for you." },
  { icon: "check", title: "Book & play", body: "Confirm your booking and hit the court!" },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="relative overflow-hidden border-y border-border/70 bg-surface py-20 md:py-24"
    >
      <Container className="relative z-[2] grid items-center gap-14 lg:grid-cols-2 lg:gap-12">
        <div className="space-y-8">
          <div className="space-y-3">
            <Eyebrow>Get started</Eyebrow>
            <h2
              id="how-title"
              className="max-w-md text-4xl font-extrabold leading-[1.08] tracking-tight text-primary-deep md:text-5xl"
            >
              Find a court &amp; book in minutes
            </h2>
          </div>
          <ol className="space-y-6">
            {STEPS.map((step) => (
              <li key={step.title} className="group relative flex items-center gap-4">
                {/* Dashed line joining this step's circle to the next one. */}
                <span
                  aria-hidden="true"
                  className="absolute left-7 top-1/2 h-[calc(100%+1.5rem)] border-l-2 border-dashed border-leaf/40 group-last:hidden"
                />
                <span className="relative inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary-deep">
                  <Icon name={step.icon} className="h-6 w-6" />
                </span>
                <LiquidGlass className="min-w-0 flex-1 rounded-2xl px-5 py-4">
                  <h3 className="text-lg font-bold">{step.title}</h3>
                  <p className="mt-1 text-sm text-muted">{step.body}</p>
                </LiquidGlass>
              </li>
            ))}
          </ol>
        </div>
        <PhoneMockup />
      </Container>
    </section>
  );
}
