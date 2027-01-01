import { cacheLife } from "next/cache";
import Link from "next/link";
import { APP_NAME, TAGLINE } from "@/lib/config";
import { manilaDateString } from "@/lib/time";
import { ReportProblemButton } from "@/components/reports/ReportProblemButton";
import { Container } from "./Container";
import { LogoMark } from "./Logo";

const LINKS = [
  { href: "/search", label: "Find a court" },
  { href: "/venues", label: "Venues" },
  { href: "/open-play", label: "Open Play" },
  { href: "/owner/apply", label: "List your court" },
  { href: "/credits", label: "Photo credits" },
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
];

async function Year() {
  "use cache";
  cacheLife("days");
  return manilaDateString(new Date()).slice(0, 4);
}

export function Footer() {
  return (
    // Extra bottom padding on phones clears the fixed tab bar.
    <footer className="border-t border-border bg-background pb-24 md:pb-0">
      {/* Task pages (data-task-page) keep just the links, so the page ends near its content. */}
      <Container className="flex flex-col gap-6 py-10 md:flex-row md:items-start md:justify-between [body:has([data-task-page])_&]:py-4">
        <div className="space-y-2 [body:has([data-task-page])_&]:hidden">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-bold tracking-tight text-primary">
            <LogoMark className="h-6 w-6" />
            {APP_NAME}
          </Link>
          <p className="text-sm text-muted">{TAGLINE}</p>
          <p className="text-xs text-muted">
            © <Year /> {APP_NAME}
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-5 text-sm">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="inline-flex min-h-11 min-w-11 items-center text-muted hover:text-primary">
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <ReportProblemButton className="inline-flex min-h-11 cursor-pointer items-center text-muted hover:text-primary" />
            </li>
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
