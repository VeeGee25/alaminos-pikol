import { describe, expect, it } from "vitest";
import type { OwnerListItem } from "../bookings/queries";
import { filterBookings, paginate } from "./booking-list";

function sheet(id: string, starts_at: string, name: string, court_id = "c1"): OwnerListItem {
  return {
    source: "sheet",
    id,
    starts_at,
    reservation: {
      id,
      court_id,
      starts_at,
      ends_at: starts_at,
      name,
      notes: null,
      source: "sheet", total_amount: 300,
      court: { name: "Court 1", venue: { id: "v", name: "Family Dink Court", owner_id: "o" } },
    },
  };
}

const items = [
  sheet("aaa", "2026-12-14T11:00:00Z", "BADinkers"),
  sheet("bbb", "2026-12-20T17:00:00Z", "Nen", "c2"), // Monday Dec 21 in Manila
  sheet("ccc", "2026-11-30T10:00:00Z", "Jen"),
];
const base = { q: "", date: "all", court: "", today: "2026-12-14" } as const;
const ids = (list: OwnerListItem[]) => list.map((i) => i.id);

describe("filterBookings", () => {
  it("searches by name and booking ID, ignoring case", () => {
    expect(ids(filterBookings(items, { ...base, q: "badink" }))).toEqual(["aaa"]);
    expect(ids(filterBookings(items, { ...base, q: "CCC" }))).toEqual(["ccc"]);
  });

  it("filters by court", () => {
    expect(ids(filterBookings(items, { ...base, court: "c2" }))).toEqual(["bbb"]);
  });

  it("filters by Manila dates", () => {
    expect(ids(filterBookings(items, { ...base, date: "week" }))).toEqual(["aaa"]);
    expect(ids(filterBookings(items, { ...base, date: "month" }))).toEqual(["aaa", "bbb"]);
    expect(ids(filterBookings(items, { ...base, date: "last_month" }))).toEqual(["ccc"]);
  });
});

describe("paginate", () => {
  const list = Array.from({ length: 45 }, (_, i) => i);

  it("returns the page and its range", () => {
    expect(paginate(list, 3)).toMatchObject({ page: 3, pages: 3, from: 41, to: 45, total: 45 });
  });

  it("keeps the page in range", () => {
    expect(paginate(list, 99).page).toBe(3);
    expect(paginate(list, Number.NaN).page).toBe(1);
    expect(paginate([], 1)).toMatchObject({ from: 0, to: 0, total: 0 });
  });
});

describe("needs payment", () => {
  const app = (id: string, payment_status: string, extra: Record<string, unknown> = {}) =>
    ({
      source: "app",
      id,
      starts_at: "2026-01-05T01:00:00Z",
      booking: {
        court_id: "c1",
        status: "accepted",
        respond_by: null,
        ends_at: "2026-01-05T02:00:00Z",
        payment_status,
        total_amount: 200,
        is_no_show: false,
        display_name: "Ben",
        player: { full_name: "Benjamin Cruz" },
        court: { name: "Court 1", venue: { name: "Hub" } },
        ...extra,
      },
    }) as unknown as OwnerListItem;
  const list = [app("u", "unpaid"), app("p", "proof_submitted"), app("d", "paid"), app("n", "unpaid", { is_no_show: true })];

  it("keeps unpaid games and proof waiting for review", () => {
    expect(ids(filterBookings(list, { ...base, due: true }))).toEqual(["u", "p"]);
  });

  it("finds a booking by either of its names", () => {
    expect(ids(filterBookings(list.slice(0, 1), { ...base, q: "ben" }))).toEqual(["u"]);
    expect(ids(filterBookings(list.slice(0, 1), { ...base, q: "benjamin" }))).toEqual(["u"]);
  });
});
