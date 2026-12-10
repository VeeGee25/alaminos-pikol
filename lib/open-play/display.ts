/**
 * Open Play labels and rules shared by server and client code.
 * Mirrors the checks in public.create_open_play / join_open_play.
 */
import type { Database } from "../supabase/database.types";
import type { BookingStatus } from "../bookings/status";
import { peso } from "../schedule";

export type SkillLevel = Database["public"]["Enums"]["skill_level"];
export type OpenPlayState = "open" | "full" | "started" | "completed" | "cancelled";

export const SKILL_LEVELS = ["all", "beginner", "intermediate", "advanced"] as const satisfies readonly SkillLevel[];

export const SKILL_LABELS: Record<SkillLevel, string> = {
  all: "All levels",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const MAX_PLAYERS_LIMIT = 24;
export const MAX_PRICE_PER_PERSON = 10_000;

const STATE_INFO: Record<OpenPlayState, { label: string; tone: "success" | "warning" | "neutral" | "error" | "accent" }> = {
  open: { label: "Spots open", tone: "accent" },
  full: { label: "Full", tone: "warning" },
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

/** The join / leave action a viewer has on a session. */
export type ViewerAction = "join" | "leave" | "host" | "login" | "none";

export function viewerAction(
  state: OpenPlayState,
  viewer: { signedIn: boolean; isHost: boolean; isJoined: boolean },
): ViewerAction {
  if (viewer.isHost) return "host";
  if (state !== "open" && state !== "full") return "none";
  if (viewer.isJoined) return "leave";
  if (state === "full") return "none";
  return viewer.signedIn ? "join" : "login";
}
