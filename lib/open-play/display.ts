/**
 * Open Play labels and rules shared by server and client code.
 * Mirrors the checks in public.create_open_play / join_open_play.
 */
import type { Database } from "../supabase/database.types";
import type { BookingStatus } from "../bookings/status";
import { peso } from "../schedule";
import { addDaysToDateString, formatManila } from "../time";

export type SkillLevel = Database["public"]["Enums"]["skill_level"];
export type OpenPlayState = "open" | "full" | "closed" | "started" | "completed" | "cancelled";

export const SKILL_LEVELS = ["all", "beginner", "intermediate", "advanced"] as const satisfies readonly SkillLevel[];

export const SKILL_LABELS: Record<SkillLevel, string> = {
  all: "All levels",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const SKILL_HINTS: Record<SkillLevel, string> = {
  all: "Anyone can join, first-timers too.",
  beginner: "New to pickleball, or still learning the rules and serve.",
  intermediate: "Can keep a rally going and knows the scoring.",
  advanced: "Plays often and competitively.",
};

export const MAX_PLAYERS_LIMIT = 24;
export const MAX_PRICE_PER_PERSON = 10_000;

const STATE_INFO: Record<OpenPlayState, { label: string; tone: "success" | "warning" | "neutral" | "error" | "accent" }> = {
  open: { label: "Spots open", tone: "accent" },
  full: { label: "Full", tone: "warning" },
  closed: { label: "Closed to new players", tone: "warning" },
  started: { label: "Started", tone: "neutral" },
  completed: { label: "Finished", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "error" },
};

export function openPlayStateLabel(state: OpenPlayState): string {
  return STATE_INFO[state].label;
}

export function openPlayStateTone(state: OpenPlayState) {
  return STATE_INFO[state].tone;
}

export function asOpenPlayState(value: string): OpenPlayState {
  return value in STATE_INFO ? (value as OpenPlayState) : "cancelled";
}

/** A stored session status as viewers see it (mirrors get_open_play's state). */
export function openPlaySessionState(
  status: Database["public"]["Enums"]["open_play_status"],
  startsAt: string | Date,
  endsAt: string | Date,
  now: Date = new Date(),
): OpenPlayState {
  if (status === "cancelled") return "cancelled";
  if (status === "completed" || new Date(endsAt).getTime() <= now.getTime()) return "completed";
  if (new Date(startsAt).getTime() <= now.getTime()) return "started";
  return status;
}

/** Running and not yet started: the host can still change it. */
export function isUpcomingState(state: OpenPlayState): boolean {
  return state === "open" || state === "full" || state === "closed";
}

/** "3 of 8 spots left" or "Full". */
export function spotsLabel(spotsLeft: number, maxPlayers: number): string {
  return spotsLeft <= 0 ? "Full" : `${spotsLeft} of ${maxPlayers} spots left`;
}

/** "₱150 each" or "Free". */
export function pricePerPersonLabel(price: number): string {
  return Number(price) === 0 ? "Free" : `${peso(Number(price))} each`;
}

/**
 * Whether a player can open their booking as Open Play (mirrors
 * create_open_play): confirmed, not started, and no session yet.
 */
export function canHostOpenPlay(
  status: BookingStatus,
  startsAt: string | Date,
  hasSession: boolean,
  now: Date = new Date(),
): boolean {
  if (hasSession) return false;
  if (status !== "accepted" && status !== "auto_accepted") return false;
  return new Date(startsAt).getTime() > now.getTime();
}

/** A starting title from the booking's time, e.g. "Wednesday evening game". */
export function suggestedTitle(startsAt: string | Date): string {
  const at = new Date(startsAt);
  const hour = Number(formatManila(at, "H"));
  const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
  return `${formatManila(at, "EEEE")} ${part} game`;
}

/** The join / leave action a viewer has on a session. */
export type ViewerAction = "join" | "leave" | "host" | "login" | "none";

export function viewerAction(
  state: OpenPlayState,
  viewer: { signedIn: boolean; isHost: boolean; isJoined: boolean },
): ViewerAction {
  if (viewer.isHost) return "host";
  if (!isUpcomingState(state)) return "none";
  if (viewer.isJoined) return "leave";
  if (state !== "open") return "none";
  return viewer.signedIn ? "join" : "login";
}

export type DayChoice = "today" | "tomorrow" | "weekend";
export const DAY_CHOICES: { id: DayChoice; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "tomorrow", label: "Tomorrow" },
  { id: "weekend", label: "Weekend" },
];

/** The Manila dates (YYYY-MM-DD) a quick date choice covers, counted from `today`. */
export function choiceDates(choice: DayChoice, today: string): string[] {
  if (choice === "today") return [today];
  if (choice === "tomorrow") return [addDaysToDateString(today, 1)];
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  if (weekday === 0) return [today];
  const saturday = addDaysToDateString(today, 6 - weekday);
  return [saturday, addDaysToDateString(saturday, 1)];
}

/** A "new event" link for Google Calendar. */
export function googleCalendarUrl(event: { title: string; startsAt: string; endsAt: string; location: string }): string {
  const stamp = (at: string) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${stamp(event.startsAt)}/${stamp(event.endsAt)}`,
    location: event.location,
  })}`;
}
