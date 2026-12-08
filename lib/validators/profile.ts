import { z } from "zod";

/**
 * Normalize a Philippine mobile number to +639XXXXXXXXX.
 * Accepts 09XXXXXXXXX, 9XXXXXXXXX, 639XXXXXXXXX and +639XXXXXXXXX, with
 * spaces, dashes, dots or parentheses. Returns null if it isn't a PH mobile.
 */
export function normalizePhMobile(input: string): string | null {
  const digits = input.trim().replace(/[\s\-().]/g, "");
  const m = /^(?:\+?63|0)?(9\d{9})$/.exec(digits);
  return m ? `+63${m[1]}` : null;
}

/** Display +639171234567 as 0917 123 4567. */
export function formatPhMobile(normalized: string | null | undefined): string {
  if (!normalized) return "";
  const m = /^\+63(9\d{2})(\d{3})(\d{4})$/.exec(normalized);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : normalized;
}

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Enter your full name")
  .max(100, "Name is too long");

export const mobileSchema = z
  .string()
  .trim()
  .min(1, "Enter your mobile number")
  .transform((v, ctx) => {
    const n = normalizePhMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a PH mobile number, e.g. 0917 123 4567" });
      return z.NEVER;
    }
    return n;
  });

export const profileSchema = z.object({
  full_name: fullNameSchema,
  mobile_number: mobileSchema,
  avatar_url: z
    .union([z.url().max(2048), z.literal("")])
    .optional()
    .transform((v) => (v ? v : null)),
});

export type ProfileInput = z.input<typeof profileSchema>;
export type ProfileValues = z.output<typeof profileSchema>;

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
