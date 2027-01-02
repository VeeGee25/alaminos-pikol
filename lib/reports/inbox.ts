/**
 * What the admin's inbox reads out of a report. The app's own forms start their
 * text in a set way (see submitProblemReport, requestSheetImport and the
 * ReportProblemButton messages), so the kind and what it is about can be told
 * from the text. A person may edit that text; then it is a plain report.
 */
import { differenceInCalendarDays, parseISO } from "date-fns";
import { formatManila, manilaDateString } from "../time";
import type { Diagnostics } from "./schema";

export type ReportKind = "booking" | "question" | "sheet" | "review" | "problem";

export const KIND_LABELS: Record<ReportKind, string> = {
  booking: "Booking",
  question: "Question",
  sheet: "Sheet request",
  review: "Review",
  problem: "Problem report",
};

/** Lower comes first among open reports. Someone is waiting on ranks below 2. */
const RANK: Record<ReportKind, number> = { booking: 0, question: 1, sheet: 1, review: 2, problem: 2 };

const BOOKING = /^About booking ([0-9a-f]{8})\b/i;
const REVIEW = /^Reporting a review of [\s\S]*?\(review ([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\)/i;
const QUESTION = /^Question\. Reply to: (.+)/;
const SHEET_PATH = /^\/admin\/venues\/[^/]+\/sheet$/;
const BOOKING_PATH = /^(?:\/owner)?\/bookings\/([0-9a-f]{8})-[0-9a-f-]{27}$/i;

interface Text {
  description: string;
  page_path: string;
}

export function reportKind({ description, page_path }: Text): ReportKind {
  if (SHEET_PATH.test(page_path) && description.startsWith("Spreadsheet import request")) return "sheet";
  if (QUESTION.test(description)) return "question";
  if (BOOKING.test(description)) return "booking";
  if (REVIEW.test(description)) return "review";
  return "problem";
}

export function parseKind(value: unknown): ReportKind | null {
  return typeof value === "string" && value in KIND_LABELS ? (value as ReportKind) : null;
}

/** Open reports: the ones with someone waiting first, then newest. */
export function byUrgency<T extends Text & { created_at: string }>(a: T, b: T): number {
  return RANK[reportKind(a)] - RANK[reportKind(b)] || Date.parse(b.created_at) - Date.parse(a.created_at);
}

/** The first eight characters of the booking a report is about, as the Bookings search takes them. */
export function bookingRef({ description, page_path }: Text): string | null {
  return (BOOKING.exec(description)?.[1] ?? BOOKING_PATH.exec(page_path)?.[1])?.toUpperCase() ?? null;
}

export function reviewId(description: string): string | null {
  return REVIEW.exec(description)?.[1] ?? null;
}

export type Part = { text: string; href?: string };

const LINKS = /(https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|((?<![\w+])(?:\+63[ -]?|0)9\d{2}[ -]?\d{3}[ -]?\d{4}(?!\d))/g;

/** Text split into plain runs and the links, email addresses and mobile numbers in it. */
export function linkParts(text: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const match of text.matchAll(LINKS)) {
    const [found, url, email] = match;
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    parts.push({ text: found, href: url ? url : email ? `mailto:${email}` : `tel:${found.replace(/[ -]/g, "")}` });
    at = match.index + found.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/**
 * Who to answer: the reply address the form or the sheet request put on its own
 * line, then the account's mobile number. Numbers quoted elsewhere in the text
 * could be anyone's, so they get no button.
 */
export function replyContacts(description: string, accountMobile?: string | null): { phone?: string; email?: string } {
  const line = /(?:^|\n)(?:Question\. )?Reply to: (.+)/.exec(description)?.[1] ?? "";
  const links = linkParts(line).flatMap((p) => p.href ?? []);
  const mobile = accountMobile?.replace(/[ -]/g, "");
  return {
    phone: links.find((h) => h.startsWith("tel:"))?.slice(4) ?? (mobile || undefined),
    email: links.find((h) => h.startsWith("mailto:"))?.slice(7),
  };
}

/** Whether the admin can open this page: others send them away to their own. */
export function canOpen(path: string): boolean {
  if (path.includes("[removed]") || path.startsWith("//")) return false;
  return /^\/(?:$|admin(?:\/|$)|venues(?:\/|$)|open-play(?:\/|$)|search$|login$|signup$|privacy$)/.test(path);
}

/** "iPhone · Safari" from a user agent string. */
export function deviceSummary(userAgent: string): string {
  const device =
    /iPhone/.test(userAgent) ? "iPhone"
    : /iPad/.test(userAgent) ? "iPad"
    : /Android/.test(userAgent) ? "Android"
    : /Windows/.test(userAgent) ? "Windows"
    : /Mac OS X/.test(userAgent) ? "Mac"
    : /Linux/.test(userAgent) ? "Linux"
    : "Unknown device";
  const browser =
    /FBAN|FBAV|FB_IAB/.test(userAgent) ? "Facebook's browser"
    : /Edg(?:e|A|iOS)?\//.test(userAgent) ? "Edge"
    : /SamsungBrowser\//.test(userAgent) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(userAgent) ? "Firefox"
    : /Chrome\/|CriOS\//.test(userAgent) ? "Chrome"
    : /Safari\//.test(userAgent) ? "Safari"
    : null;
  return browser ? `${device} · ${browser}` : device;
}

export function diagnosticsSummary(d: Diagnostics): string {
  return [
    deviceSummary(d.userAgent),
    d.installed ? "installed app" : "in the browser",
    ...(d.online ? [] : ["offline"]),
    `${d.errors.length} ${d.errors.length === 1 ? "error" : "errors"}`,
  ].join(" · ");
}

/** "Jan 2, 9:14 AM", with the year once it isn't this one. */
export function reportDate(at: string, now: Date): string {
  const sameYear = formatManila(at, "yyyy") === formatManila(now, "yyyy");
  return formatManila(at, sameYear ? "MMM d, h:mm a" : "MMM d, yyyy, h:mm a");
}

/** "today", "yesterday" or "3 days ago", by Manila calendar days. */
export function reportAge(at: string, now: Date): string {
  const days = differenceInCalendarDays(parseISO(manilaDateString(now)), parseISO(manilaDateString(at)));
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

const VIEW_KEYS = ["filter", "kind", "q", "page"];

/** The list someone is looking at, as a query string holding only what names it. */
export function viewQuery(query: string): URLSearchParams {
  const from = new URLSearchParams(query);
  const kept = new URLSearchParams();
  for (const key of VIEW_KEYS) {
    const value = from.get(key);
    if (value) kept.set(key, value.slice(0, 100));
  }
  return kept;
}
