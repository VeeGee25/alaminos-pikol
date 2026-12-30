import { describe, expect, it } from "vitest";
import { cleanPath, cleanText } from "./sanitize";

describe("cleanPath", () => {
  it("drops the query, hash and origin", () => {
    expect(cleanPath("https://example.com/search?date=2027-01-01#top")).toBe("/search");
  });
  it("removes claim tokens", () => {
    expect(cleanPath("/claim/abc123XYZ")).toBe("/claim/[removed]");
  });
});

describe("cleanText", () => {
  it("removes tokens, claim links and emails", () => {
    const out = cleanText(
      "GET /auth/confirm?token_hash=pkce_abc&type=recovery /claim/s3cret eyJhbGci.eyJzdWIi.c2ln juan@example.com",
    );
    for (const secret of ["pkce_abc", "s3cret", "eyJ", "juan@"]) expect(out).not.toContain(secret);
    expect(out).toContain("type=recovery");
  });
});
