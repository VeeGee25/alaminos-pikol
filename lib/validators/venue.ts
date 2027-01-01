import { z } from "zod";
import { manilaDateString } from "@/lib/time";
import { AMENITY_KEYS } from "@/lib/venues/constants";
import { fullNameSchema, mobileSchema, normalizePhMobile } from "./profile";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .transform((v) => (v === "" ? null : v));

/** Required PH mobile, stored as +639XXXXXXXXX. */
const requiredMobile = z
  .string()
  .trim()
  .min(1, "Enter a mobile number")
  .transform((v, ctx) => {
    const n = normalizePhMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a PH mobile number, e.g. 0917 123 4567" });
      return z.NEVER;
    }
    return n;
  });

/** Optional PH mobile: empty → null. */
const optionalMobile = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const n = normalizePhMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a PH mobile number, e.g. 0917 123 4567" });
      return z.NEVER;
    }
    return n;
  });

// ---------------------------------------------------------------- applications

export const ownerApplicationSchema = z.object({
  business_name: z.string().trim().min(2, "Enter your business or venue name").max(120),
  contact_number: requiredMobile,
  venue_address: z.string().trim().min(5, "Enter the venue address").max(300),
  document_path: optionalText(500),
});

export const reviewNoteSchema = z.object({
  id: z.guid(),
  note: z.string().trim().max(1000),
});

/** An admin creating a court owner's account. */
export const ownerInviteSchema = z.object({
  full_name: fullNameSchema,
  /** Empty: the owner adds it later through a claim link. */
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(""), z.email("Enter a valid email address")])),
  mobile_number: mobileSchema,
});

// ---------------------------------------------------------------- venues

export const venueBasicsSchema = z.object({
  name: z.string().trim().min(2, "Enter the venue name").max(100),
  barangay: z.string().trim().min(2, "Enter the barangay").max(60),
  address: z.string().trim().max(300),
  contact_number: optionalMobile,
  description: optionalText(2000),
});

const coordinate = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = Number(v);
      if (!Number.isFinite(n) || n < min || n > max) {
        ctx.addIssue({ code: "custom", message: "Pick the location on the map" });
        return z.NEVER;
      }
      return Math.round(n * 1e6) / 1e6;
    });

export const venueDetailsSchema = venueBasicsSchema
  .extend({
    amenities: z.array(z.enum(AMENITY_KEYS as [string, ...string[]])).max(AMENITY_KEYS.length),
    lat: coordinate(-90, 90),
    lng: coordinate(-180, 180),
  })
  .refine((v) => (v.lat === null) === (v.lng === null), { path: ["lat"], message: "Pick the location on the map" });

/** A new venue: the basics plus a required map pin, so every venue can go on the players' map. */
export const venueCreateSchema = venueBasicsSchema
  .extend({
    lat: coordinate(-90, 90),
    lng: coordinate(-180, 180),
  })
  .refine((v) => v.lat !== null && v.lng !== null, { path: ["lat"], message: "Pin your venue on the map" });

export const venuePaymentSchema = z.object({
  gcash_name: optionalText(100),
  gcash_number: optionalMobile,
  qr_image_path: optionalText(500),
});

export const venuePolicySchema = z.object({
  // -1 = no cancellation (NO_CANCELLATION).
  cancellation_cutoff_hours: z.coerce
    .number()
    .int()
    .refine((h) => h === -1 || (h >= 0 && h <= 168), "Choose a cancellation option"),
  cancellation_policy_note: optionalText(1000),
});

// ---------------------------------------------------------------- courts

export const courtSchema = z.object({
  name: z.string().trim().min(1, "Enter a court name").max(60),
  is_indoor: z.boolean(),
  has_lights: z.boolean(),
  surface: optionalText(60),
});

export const bookableUntilSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
      ctx.addIssue({ code: "custom", message: "Choose a valid date" });
      return z.NEVER;
    }
    if (v < manilaDateString(new Date())) {
      ctx.addIssue({ code: "custom", message: "Choose today or a later date" });
      return z.NEVER;
    }
    return v;
  });

const storedRange = {
  weekday: z.number().int().min(0).max(6),
  start: z.number().int().min(0).max(23),
  end: z.number().int().min(1).max(24),
};

export const scheduleSchema = z.object({
  hours: z
    .array(z.object(storedRange).refine((r) => r.end > r.start, "Invalid range"))
    .max(7 * 24),
  rates: z
    .array(
      z
        .object({
          ...storedRange,
          rate: z.number().positive().max(99999),
          label: z.string().trim().max(40).nullable(),
        })
        .refine((r) => r.end > r.start, "Invalid range"),
    )
    .max(7 * 24),
});

export type ScheduleInput = z.infer<typeof scheduleSchema>;
