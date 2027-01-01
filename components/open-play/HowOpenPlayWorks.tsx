import { SKILL_HINTS, SKILL_LABELS, SKILL_LEVELS } from "@/lib/open-play/display";

export function HowOpenPlayWorks() {
  return (
    <details className="rounded-card border border-border bg-surface px-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">How Open Play works</summary>
      <div className="space-y-3 pb-4 text-sm">
        <p className="text-pretty">
          A host books a court and opens it to others. Join before it starts, then pay the host after you play, in cash or GCash.
          The app doesn&apos;t collect the money. The host can close a session to new players and keep the court. If the host cancels
          the court booking, everyone who joined is notified.
        </p>
        <dl className="space-y-1">
          {SKILL_LEVELS.map((s) => (
            <div key={s}>
              <dt className="inline font-semibold">{SKILL_LABELS[s]}: </dt>
              <dd className="inline text-muted">{SKILL_HINTS[s]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}
