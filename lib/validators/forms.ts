/**
 * Form rules shared by the server actions and the as-you-type checks in the
 * browser, so both show the same messages.
 */
import { z } from "zod";
import { MAX_PLAYERS_LIMIT, MAX_PRICE_PER_PERSON, SKILL_LEVELS } from "@/lib/open-play/display";
import { MAX_REPLY, MAX_REVIEW_COMMENT } from "@/lib/reviews/display";
import { spreadsheetIdFrom } from "@/lib/sheets/parse";
import { emailSchema } from "./auth";

const CANCEL_REASONS = ["rain", "maintenance", "private_event", "emergency", "other"] as const;

export const decisionSchema = z.object({
  id: z.guid(),
  decision: z.enum(["accept", "reject"]),
  reason: z.string().trim().max(500),
});

export const ownerCancelSchema = z.object({
  id: z.guid(),
  reason: z.enum(CANCEL_REASONS, { error: "Choose a reason." }),
  note: z.string().trim().max(500, "Keep the note under 500 characters."),
});

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

export const closureSchema = z
  .object({
    venue_id: z.guid({ error: "Pick a venue." }),
    court_ids: z.array(z.guid()),
    all_courts: z.boolean(),
    start_date: DATE,
    start_hour: z.coerce.number().int().min(0).max(23),
    end_date: DATE,
    end_hour: z.coerce.number().int().min(1).max(24),
    reason: z.enum(CANCEL_REASONS, { error: "Choose a reason." }),
    note: z.string().trim().max(500, "Keep the note under 500 characters."),
  })
  .refine((v) => v.all_courts || v.court_ids.length > 0, { path: ["court_ids"], message: "Pick at least one court.", when: () => true })
  .refine(
    (v) => !v.start_date || !v.end_date || v.end_date > v.start_date || (v.end_date === v.start_date && Number(v.end_hour) > Number(v.start_hour)),
    { path: ["end_date"], message: "The closure must end after it starts.", when: () => true },
  );

const detailsShape = {
  title: z.string().trim().min(3, "Give the session a title (at least 3 characters).").max(80, "Keep the title under 80 characters."),
  max_players: z.coerce
    .number({ error: "Enter a number." })
    .int("Enter a whole number.")
    .min(2, "At least 2 players, including you.")
    .max(MAX_PLAYERS_LIMIT, `At most ${MAX_PLAYERS_LIMIT} players.`),
  price_per_person: z.coerce
    .number({ error: "Enter an amount (0 for free)." })
    .min(0, "The price can't be negative.")
    .max(MAX_PRICE_PER_PERSON, "That price is too high.")
    .refine((n) => Math.round(n * 100) === n * 100, "Use at most 2 decimals."),
  skill_level: z.enum(SKILL_LEVELS, { error: "Choose a skill level." }),
  description: z.string().trim().max(1000, "Keep the description under 1,000 characters."),
};

export const sessionEditSchema = z.object({ id: z.guid(), ...detailsShape });

export const playerHostSchema = z.object({ booking_id: z.guid(), ...detailsShape });

export const ownerHostSchema = z.object({
  court_id: z.guid({ error: "Choose a court." }),
  date: z.iso.date({ error: "Choose a date." }),
  start_hour: z.coerce.number().int().min(0, "Choose a start time.").max(23, "Choose a start time."),
  hours: z.coerce.number().int().min(1, "Choose how long.").max(12, "At most 12 hours."),
  ...detailsShape,
});

export const proofSchema = z.object({
  id: z.guid(),
  reference: z
    .string()
    .trim()
    .min(4, "Enter the reference number from your GCash receipt.")
    .max(100, "That reference number is too long.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "Use only the letters and numbers of the reference."),
  proof_path: z.string().min(1, "Upload a screenshot of your payment.").max(300),
});

export const rejectSchema = z.object({
  id: z.guid(),
  note: z.string().trim().min(3, "Tell the player what's wrong with the payment.").max(500, "Keep the note under 500 characters."),
});

export const reviewSchema = z.object({
  venue_id: z.guid(),
  rating: z.coerce
    .number({ error: "Choose a rating from 1 to 5 stars." })
    .int("Choose a rating from 1 to 5 stars.")
    .min(1, "Choose a rating from 1 to 5 stars.")
    .max(5, "Choose a rating from 1 to 5 stars."),
  comment: z.string().trim().max(MAX_REVIEW_COMMENT, "Keep the comment under 1,000 characters."),
});

export const replySchema = z.object({
  id: z.guid(),
  reply: z.string().trim().min(2, "Write a reply first.").max(MAX_REPLY, "Keep the reply under 1,000 characters."),
});

/** A rejection always needs a reason the player can read. */
export const rejectReasonSchema = z.object({
  reason: z.string().trim().min(3, "Add a short reason for the player.").max(500, "Keep the reason under 500 characters."),
});

export const claimSchema = z.object({ email: emailSchema });

export const sheetLinkSchema = z.object({
  sheet_url: z
    .string()
    .refine((v) => spreadsheetIdFrom(v) !== null, "Paste the full link, starting with https://docs.google.com/spreadsheets/."),
});
