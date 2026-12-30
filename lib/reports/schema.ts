import { z } from "zod";

/** The client keeps screenshots under this, inside the 1 MB Server Action limit. */
export const MAX_SCREENSHOT_BYTES = 800 * 1024;

export const diagnosticsSchema = z.object({
  userAgent: z.string().max(400),
  screen: z.string().max(40),
  viewport: z.string().max(40),
  language: z.string().max(40),
  online: z.boolean(),
  installed: z.boolean(),
  reportedAt: z.string().max(40),
  errorId: z.string().max(100).optional(),
  errors: z.array(z.object({ at: z.string().max(40), message: z.string().max(500) })).max(20),
});

export type Diagnostics = z.infer<typeof diagnosticsSchema>;

export const reportSchema = z.object({
  description: z
    .string()
    .trim()
    .min(5, "Tell us a little more about what happened.")
    .max(2000, "Keep it under 2000 characters."),
  page: z.string().max(2000),
});
