/** Browser side of "Report a problem": opening it, and remembering recent errors. */
import { cleanText } from "./sanitize";
import type { Diagnostics } from "./schema";

export const OPEN_EVENT = "report-problem";

export interface OpenDetail {
  /** Next.js error digest, to match the server log. */
  errorId?: string;
  /** Starts the description, e.g. with the booking it is about. */
  message?: string;
  /** A question for the admin, who needs somewhere to reply. */
  ask?: boolean;
}

export function openProblemReport(detail: OpenDetail = {}) {
  window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail }));
}

const errors: Diagnostics["errors"] = [];
let watching = false;

function remember(value: unknown) {
  const message = value instanceof Error ? `${value.name}: ${value.message}` : String(value);
  errors.push({ at: new Date().toISOString(), message: cleanText(message) });
  if (errors.length > 20) errors.shift();
}

/** Keep the last errors in memory. They leave the device only if the user sends them. */
export function watchErrors() {
  if (watching) return;
  watching = true;
  window.addEventListener("error", (e) => remember(e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => remember(e.reason));
  const original = console.error;
  console.error = (...args: unknown[]) => {
    remember(args.find((a) => a instanceof Error) ?? args.filter((a) => typeof a === "string").join(" "));
    original.apply(console, args);
  };
}

export function collectDiagnostics(errorId?: string): Diagnostics {
  return {
    userAgent: navigator.userAgent.slice(0, 400),
    screen: `${window.screen.width}×${window.screen.height}`,
    viewport: `${window.innerWidth}×${window.innerHeight}`,
    language: navigator.language,
    online: navigator.onLine,
    installed: window.matchMedia("(display-mode: standalone)").matches,
    reportedAt: new Date().toISOString(),
    errorId,
    errors: [...errors],
  };
}
