import { describe, expect, it } from "vitest";
import {
  bookingRef,
  byUrgency,
  canOpen,
  deviceSummary,
  linkParts,
  replyContacts,
  reportAge,
  reportDate,
  reportKind,
  reviewId,
  viewQuery,
} from "./inbox";

const report = (description: string, page_path = "/", created_at = "2027-01-01T00:00:00Z") => ({
  description,
  page_path,
  created_at,
});
const ID = "9a1e4d2c-55b0-4c3a-8f17-2b6c0d9e4a11";

describe("reportKind", () => {
  it("reads the openings the app's forms write", () => {
    expect(reportKind(report("Question. Reply to: 0917 123 4567\n\nHow?"))).toBe("question");
    expect(reportKind(report("About booking 9A1E4D2C (Court 1): I need to cancel."))).toBe("booking");
    expect(reportKind(report(`Reporting a review of Club by Ana (review ${ID}). What is wrong with it: x`))).toBe("review");
    expect(reportKind(report("Spreadsheet import request for Club.", `/admin/venues/${ID}/sheet`))).toBe("sheet");
    expect(reportKind(report("I tapped Book and nothing happened."))).toBe("problem");
  });
  it("needs the admin path before calling something a sheet request", () => {
    expect(reportKind(report("Spreadsheet import request for Club.", "/login"))).toBe("problem");
  });
});

describe("byUrgency", () => {
  it("puts bookings, then other waiting people, then the rest, newest first", () => {
    const list = [
      report("older bug", "/", "2027-01-01T00:00:00Z"),
      report("newer bug", "/", "2027-01-03T00:00:00Z"),
      report("Question. Reply to: a@b.co\n\nHi", "/", "2027-01-02T00:00:00Z"),
      report("About booking 9A1E4D2C: x", "/", "2026-12-01T00:00:00Z"),
    ];
    expect(list.sort(byUrgency).map((r) => r.description.slice(0, 5))).toEqual(["About", "Quest", "newer", "older"]);
  });
});

describe("what a report is about", () => {
  it("finds the booking in the text or the page", () => {
    expect(bookingRef(report("About booking 9a1e4d2c: x"))).toBe("9A1E4D2C");
    expect(bookingRef(report("blank screen", `/owner/bookings/${ID}`))).toBe("9A1E4D2C");
    expect(bookingRef(report("blank screen", "/owner/bookings"))).toBeNull();
  });
  it("finds the review", () => {
    expect(reviewId(`Reporting a review of Club by Ana (review ${ID}). What is wrong`)).toBe(ID);
  });
});

describe("linkParts", () => {
  it("links addresses, numbers and https links, and keeps the rest", () => {
    const parts = linkParts("Call +63 917 123 4567 or ana@mail.com, see https://docs.google.com/x.");
    expect(parts.flatMap((p) => p.href ?? [])).toEqual([
      "tel:+639171234567",
      "mailto:ana@mail.com",
      "https://docs.google.com/x",
    ]);
    expect(parts.map((p) => p.text).join("")).toBe("Call +63 917 123 4567 or ana@mail.com, see https://docs.google.com/x.");
  });
  it("leaves other links and long numbers alone", () => {
    expect(linkParts("javascript:alert(1) ref 109171234567").some((p) => p.href)).toBe(false);
  });
});

describe("replyContacts", () => {
  it("prefers the reply line over the account, and ignores other numbers", () => {
    expect(replyContacts("Question. Reply to: 0917-123-4567\n\nmy friend is 09180000000", "09990000000")).toEqual({
      phone: "09171234567",
      email: undefined,
    });
    expect(replyContacts("bug, call 09180000000", "09990000000").phone).toBe("09990000000");
    expect(replyContacts("x\nReply to: Ana, 09171234567, ana@mail.com").email).toBe("ana@mail.com");
  });
});

describe("canOpen", () => {
  it("allows only pages an admin can visit", () => {
    expect(canOpen("/venues/club")).toBe(true);
    expect(canOpen("/admin/venues/1/sheet")).toBe(true);
    expect(canOpen("/owner/bookings")).toBe(false);
    expect(canOpen("/claim/[removed]")).toBe(false);
    expect(canOpen("//evil.example")).toBe(false);
  });
});

describe("labels", () => {
  it("names the device and browser", () => {
    expect(deviceSummary("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Version/18.0 Safari/604.1")).toBe("iPhone · Safari");
    expect(deviceSummary("Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36")).toBe("Android · Chrome");
  });
  it("shows the year only for older reports, and counts Manila days", () => {
    const now = new Date("2027-01-02T04:00:00Z");
    expect(reportDate("2027-01-01T01:00:00Z", now)).toBe("Jan 1, 9:00 AM");
    expect(reportDate("2026-12-30T01:00:00Z", now)).toBe("Dec 30, 2026, 9:00 AM");
    expect(reportAge("2027-01-01T15:59:00Z", now)).toBe("yesterday");
    expect(reportAge("2027-01-01T16:00:00Z", now)).toBe("today");
  });
});

describe("viewQuery", () => {
  it("keeps only what names the list", () => {
    expect(viewQuery("filter=resolved&page=2&done=resolved&next=//x").toString()).toBe("filter=resolved&page=2");
  });
});
