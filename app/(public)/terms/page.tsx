import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms of use" };

const CONTACT_EMAIL = "admin.picklehub@gmail.com";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold">Terms of use</h1>
        <p className="text-sm text-muted">Last updated: January 2, 2027</p>
        <p>
          Alaminos Pikol is a pickleball court booking service for Alaminos City. By creating an account or using the
          service, you agree to these terms. If you do not agree, please do not use it.
        </p>
      </header>

      <Section title="What the service does">
        <p>
          We show courts, their schedules and prices, and pass booking requests between players and venues. The venues
          are run by their own owners, not by us. Each owner is responsible for their courts, prices, opening hours,
          rules and the safety of their premises.
        </p>
        <p>Alaminos Pikol currently charges no platform fees.</p>
      </Section>

      <Section title="Your account">
        <ul className="list-disc space-y-2 pl-5">
          <li>Give your real name and a mobile number that works. Venues use them to reach you about bookings.</li>
          <li>Keep your sign-in details to yourself. You are responsible for what happens under your account.</li>
          <li>If you are under 18, use the service only with permission from a parent or guardian.</li>
        </ul>
      </Section>

      <Section title="Bookings">
        <ul className="list-disc space-y-2 pl-5">
          <li>A booking request holds the time you picked while the venue answers it.</li>
          <li>
            The venue has 5 minutes to accept or reject the request. If it does neither, the booking is accepted
            automatically. Bookings that start within 30 minutes are accepted immediately.
          </li>
          <li>
            A venue may cancel a booking or close a court, for example because of rain or maintenance. We notify you in
            the app.
          </li>
          <li>Book only times you intend to play. Do not hold courts you will not use.</li>
        </ul>
      </Section>

      <Section title="Cancellations and no-shows">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Each venue sets its own cancellation policy, including how long before the start you can cancel and whether
            confirmed bookings can be cancelled at all. The policy is shown before you book.
          </li>
          <li>When it is too late to cancel in the app, contact the venue.</li>
          <li>
            If you do not turn up, the venue can mark the booking as a no-show. Venues can see your past no-shows and
            unpaid bookings.
          </li>
        </ul>
      </Section>

      <Section title="Payments">
        <ul className="list-disc space-y-2 pl-5">
          <li>You pay after you play, directly to the venue, by GCash or in cash.</li>
          <li>For GCash, send the correct reference number and a genuine receipt. The venue confirms the payment.</li>
          <li>
            We do not receive, hold or refund your money. Settle payment disputes and refunds with the venue. You can
            report a problem to us and we will help where we can.
          </li>
        </ul>
      </Section>

      <Section title="Open Play">
        <p>
          A player who has booked a court can open it to others and set a price per person. You pay the host after you
          play, in cash or GCash. Hosts are responsible for their sessions and for the court booking behind them. A host
          can remove players from a session.
        </p>
      </Section>

      <Section title="Reviews and other content">
        <ul className="list-disc space-y-2 pl-5">
          <li>Write reviews that are honest and about your own experience. You cannot review your own venue.</li>
          <li>Do not post anything abusive, false, unlawful or private about another person.</li>
          <li>You allow us to show what you post in the service. Venue owners can reply to reviews.</li>
          <li>We may hide or delete content that breaks these terms.</li>
        </ul>
      </Section>

      <Section title="Venue owners">
        <ul className="list-disc space-y-2 pl-5">
          <li>List only venues you have the right to rent out, and keep their details, prices and schedule accurate.</li>
          <li>Honor confirmed bookings, and tell players as early as you can when you have to cancel.</li>
          <li>
            Use players&apos; names, contact numbers and payment proofs only to manage their bookings, and protect them as
            the Data Privacy Act of 2012 requires.
          </li>
        </ul>
      </Section>

      <Section title="Fair use">
        <p>
          Do not make false bookings, pretend to be someone else, try to get into accounts or data that are not yours,
          or disrupt the service.
        </p>
      </Section>

      <Section title="Suspension and closing your account">
        <p>
          We may suspend an account or a venue that breaks these terms. A suspended account can still browse but cannot
          book, join or host Open Play, or post reviews. You can ask us to delete your account at any time; see the{" "}
          <Link href="/privacy#data-deletion" className="font-medium underline">
            privacy policy
          </Link>
          .
        </p>
      </Section>

      <Section title="Our responsibility">
        <p>
          The service is provided as it is. We work to keep it accurate and available, but we cannot promise it will
          never fail or that every listing is correct. Playing sport carries a risk of injury, and you play at your own
          risk. As far as the law allows, we are not liable for injuries, lost or damaged property, or disputes between
          players, hosts and venues. Nothing here removes rights that the law gives you and that cannot be waived.
        </p>
      </Section>

      <Section title="Changes and contact">
        <p>
          We may change these terms and will update the date above when we do. Continuing to use the service means you
          accept the change. These terms are governed by the laws of the Philippines. Questions:{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium underline">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </Section>
    </article>
  );
}
