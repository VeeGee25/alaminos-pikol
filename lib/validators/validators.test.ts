import { describe, expect, it } from "vitest";
import { formatPhMobile, normalizePhMobile, profileSchema } from "./profile";
import { changePasswordSchema, safeNextPath, signUpSchema } from "./auth";

describe("normalizePhMobile", () => {
  it.each([
    ["09171234567", "+639171234567"],
    ["0917 123 4567", "+639171234567"],
    ["+63 917-123-4567", "+639171234567"],
    ["639171234567", "+639171234567"],
    ["9171234567", "+639171234567"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizePhMobile(input)).toBe(expected);
  });

  it.each(["", "12345", "0817123456", "+1 415 555 0100", "091712345678"])("rejects %s", (input) => {
    expect(normalizePhMobile(input)).toBeNull();
  });

  it("formats for display", () => {
    expect(formatPhMobile("+639171234567")).toBe("0917 123 4567");
  });
});

describe("profileSchema", () => {
  it("normalizes and nulls an empty avatar", () => {
    const r = profileSchema.parse({ full_name: "  Ana Reyes ", mobile_number: "0917 123 4567", avatar_url: "" });
    expect(r).toEqual({ full_name: "Ana Reyes", mobile_number: "+639171234567", avatar_url: null });
  });

  it("rejects a bad mobile", () => {
    expect(profileSchema.safeParse({ full_name: "Ana", mobile_number: "123" }).success).toBe(false);
  });
});

describe("signUpSchema", () => {
  it("requires matching passwords of 8+ chars", () => {
    expect(signUpSchema.safeParse({ email: "a@b.co", password: "short", confirm_password: "short" }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: "a@b.co", password: "longenough", confirm_password: "different1" }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: "A@B.co", password: "longenough", confirm_password: "longenough" }).data?.email).toBe("a@b.co");
  });
});

describe("as-you-type checks", () => {
  it("reports a password mismatch while other fields are still invalid", () => {
    const r = changePasswordSchema.safeParse({ current_password: "", password: "short", confirm_password: "other" });
    expect(r.error?.issues.map((i) => i.path[0])).toContain("confirm_password");
  });
});

describe("safeNextPath", () => {
  it.each([
    [null, "/"],
    ["/bookings?tab=past", "/bookings?tab=past"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});
