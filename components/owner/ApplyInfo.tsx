import { AskAdmin } from "./AskAdmin";
import { OWNER_STEPS } from "@/lib/owner/steps";

/** What listing takes, for someone deciding whether to apply. */
export function ApplyInfo() {
  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <h2 className="text-lg font-bold">What you need</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>Your venue name and address</li>
          <li>A mobile number we can reach you on</li>
          <li>Optional: a business permit, DTI registration or venue photo</li>
        </ul>
        <p className="text-sm text-muted">
          Listing is free. If you keep reservations in a Google Sheet, you can bring them in.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">How it works</h2>
        <ol className="space-y-3">
          {OWNER_STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{step.title}</p>
                <p className="text-sm text-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <p className="text-sm text-muted">
        To apply: create an account, confirm your email, add your name and mobile number, then send your venue details.
      </p>
      <AskAdmin />
    </div>
  );
}
