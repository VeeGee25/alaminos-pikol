import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { Icon, type IconName } from "@/components/layout/Icon";
import { PhoneMockup } from "./PhoneMockup";

const STEPS: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: "search", title: "Search a court", body: "Explore available pickleball courts in Alaminos." },
  { icon: "calendarDays", title: "Choose your schedule", body: "Pick a date and time that works for you." },
  { icon: "check", title: "Book & play", body: "The owner has 5 minutes to answer, or your booking is accepted. Pay after you play, by GCash or cash at the venue. You'll need a free account. Each venue sets its own cancellation cutoff." },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-title"
      className="relative overflow-hidden border-y border-border/70 bg-surface py-12 md:py-16"
    >
      {/* The soft green sweep behind the phone. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 right-0 z-0 h-2/5 w-full fill-accent/45 lg:h-3/5 lg:w-1/2"
      >
        <path d="M0 100C30 94 38 66 58 46S86 24 100 0V100Z" />
      </svg>
      <Reveal>
      <Container className="relative z-[2] grid items-center gap-10 lg:grid-cols-2 lg:gap-12">
        <div className="space-y-8">
          <div>
            <h2
              id="how-title"
              className="max-w-md text-4xl font-extrabold tracking-tight text-primary-deep md:text-5xl"
            >
              How booking works
            </h2>
          </div>
          <ol className="max-w-md space-y-5">
            {STEPS.map((step) => (
              <li key={step.title} className="group relative flex items-center gap-4">
                {/* Dashed line joining this step's circle to the next one. */}
                <span
                  aria-hidden="true"
                  className="absolute left-8 top-1/2 h-[calc(100%+1.25rem)] -translate-x-1/2 border-l-2 border-dashed border-leaf/40 group-last:hidden"
                />
                {/* The solid backing hides the line behind the see-through tint. */}
                <span className="relative h-16 w-16 shrink-0 rounded-full bg-surface">
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-accent/30 text-primary-deep">
                    <Icon name={step.icon} className="h-7 w-7 [stroke-width:2.4]" />
                  </span>
                </span>
                <div className="min-w-0 flex-1 rounded-2xl bg-white px-5 py-4 shadow-[0_8px_28px] shadow-primary-deep/10">
                  <h3 className="text-lg font-bold leading-snug">{step.title}</h3>
                  <p className="mt-0.5 text-pretty text-sm text-text/85">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <PhoneMockup />
      </Container>
      </Reveal>
    </section>
  );
}
