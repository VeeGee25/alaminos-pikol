import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

const CONTACT_EMAIL = "admin.picklehub@gmail.com";

function ContactLink({ subject }: { subject?: string }) {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  return (
    <a href={`mailto:${CONTACT_EMAIL}${query}`} className="font-medium underline">
      {CONTACT_EMAIL}
    </a>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-8 leading-relaxed">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold">Privacy policy</h1>
        <p className="text-sm text-muted">Last updated: December 31, 2026</p>
        <p>
          Alaminos Pikol is a pickleball court booking service for Alaminos. This page explains what we collect, why,
          who can see it and how to have it deleted.
        </p>
      </header>

      <Section title="What we collect">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Account details:</strong> your name, email address, mobile number and profile photo.
          </li>
          <li>
            <strong>Google or Facebook sign-in:</strong> if you use either, we receive your name, email address and
            profile picture. We never receive your password, and we do not post on your behalf.
          </li>
          <li>
            <strong>Bookings and play:</strong> bookings, cancellations, no-shows, Open Play sessions, reviews and
            replies.
          </li>
          <li>
            <strong>Payments:</strong> the payment method, reference number and receipt image you submit. Payments are
            made directly to the venue; we do not process or store card or e-wallet credentials.
          </li>
          <li>
            <strong>Venue owners:</strong> business name, contact number, address, supporting documents, venue details,
            photos, map location and GCash or QR Ph payment details.
          </li>
          <li>
            <strong>Problem reports:</strong> what you write and the page you were on. If you choose to include them,
            also a picture of that page and details about your device, browser and recent errors. Only our
            administrators see these, and pictures are deleted after about 90 days. We also keep a scrambled form of
            your network address to limit spam.
          </li>
          <li>
            <strong>Notifications:</strong> your preferences and, if you turn on push notifications, the subscription
            details your browser gives us.
          </li>
        </ul>
      </Section>

      <Section id="google-user-data" title="Google user data">
        <p>
          When you choose &quot;Continue with Google&quot;, Alaminos Pikol asks Google only for the basic sign-in scopes
          (<code>openid</code>, <code>email</code> and <code>profile</code>). We do not request access to your Gmail,
          Google Drive, Calendar, Contacts or any other Google service.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Data we access:</strong> your Google account name, email address and profile picture.
          </li>
          <li>
            <strong>How we use it:</strong> to create your account and sign you in, to show your name and photo in the
            app, and to send booking emails and notifications to your email address. Nothing else.
          </li>
          <li>
            <strong>How we share it:</strong> we do not sell it, do not share it for advertising, and do not transfer
            it to anyone except the service providers listed below who host and run the app for us, or where the law
            requires it. Venue owners see your name and contact details only for bookings made at their venue.
          </li>
          <li>
            <strong>How we protect it:</strong> it is stored in our Supabase database behind access rules, transmitted
            over HTTPS, and available only to you, the venue for your bookings, and our administrators.
          </li>
          <li>
            <strong>How long we keep it, and how to delete it:</strong> until you delete your account. See{" "}
            <a href="#data-deletion" className="font-medium underline">
              Deleting your data
            </a>
            .
          </li>
        </ul>
        <p>
          Alaminos Pikol&apos;s use and transfer of information received from Google APIs to any other app will adhere
          to the{" "}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy#limited-use"
            className="font-medium underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements. We do not use Google user data to train AI or machine learning
          models, and no person reads it except as needed for support, security or legal reasons.
        </p>
      </Section>

      <Section title="Google Sheets sync (venue owners)">
        <p>
          Venue owners can optionally connect a Google Sheet to manage bookings. This does not use your Google
          login. You share your own sheet with our service account as an editor, and we read and write only that
          sheet, to import reservations and to update booking rows. We do not browse your Drive or access any other
          file. Rows we add for bookings made in the app show the player&apos;s name, date, time and court, and nothing
          else (no phone number, email or payment details). You can stop at any time by removing our service account from the sheet&apos;s sharing settings or
          disconnecting it in the app.
        </p>
      </Section>

      <Section title="How we use it">
        <p>
          We use this information to run your account, hold and confirm bookings, let venues verify payments, send
          booking notifications, show reviews and keep the service safe. We do not sell your information or use it for
          advertising.
        </p>
      </Section>

      <Section title="Who can see it">
        <ul className="list-disc space-y-2 pl-5">
          <li>Venue owners see the details of bookings at their venues, including your name, contact and payment proof.</li>
          <li>Other players may see your name and photo on Open Play sessions and reviews.</li>
          <li>Signed-in users can see your first name on a court&apos;s calendar, on the hours you booked. For a reservation a venue recorded outside the app, they see the name as the venue wrote it.</li>
          <li>Venue details that owners publish are visible to everyone.</li>
          <li>Our administrators can access account information to support users and moderate the service.</li>
          <li>
            Service providers process data for us: Supabase (database, sign-in and file storage), Vercel (hosting), our
            email delivery provider, and your browser&apos;s push service. Maps are loaded from OpenStreetMap, which
            receives your IP address when a map is shown.
          </li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>We use cookies to keep you signed in. We do not use advertising or tracking cookies.</p>
      </Section>

      <Section title="How long we keep it">
        <p>
          We keep your information while your account is active. After an account is deleted, past bookings, payment
          records and reviews are kept under &quot;Deleted user&quot; so venue records stay accurate.
        </p>
      </Section>

      <Section id="data-deletion" title="Deleting your data">
        <p>To delete your account and personal data, including data received from Google or Facebook:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Email <ContactLink subject="Delete my account" /> from the email address on your account, with the subject
            &quot;Delete my account&quot;.
          </li>
          <li>We may reply to confirm the request is yours.</li>
          <li>We delete your account within 30 days and tell you when it is done.</li>
        </ol>
        <p>
          Deletion removes your sign-in, name, email address, mobile number, profile photo, owner application and
          documents, notifications and push subscriptions. Upcoming bookings are cancelled. Past bookings, payment
          records and reviews remain under &quot;Deleted user&quot;. If you own a venue, it has to be removed first.
        </p>
        <p>
          You can also remove Alaminos Pikol from your Google or Facebook account settings. That stops future access but
          does not delete data we already hold, so email us for that.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          Under the Data Privacy Act of 2012, you may ask to access, correct or delete your personal data, object to how
          it is used, or file a complaint with the National Privacy Commission.
        </p>
      </Section>

      <Section title="Changes and contact">
        <p>
          We will update the date above when this policy changes. Questions or requests: <ContactLink />.
        </p>
      </Section>
    </article>
  );
}
