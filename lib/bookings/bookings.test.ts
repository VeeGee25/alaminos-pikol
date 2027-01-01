import { describe, expect, it } from "vitest";
import {
  bookingTimeLabel,
  paymentOwed,
  playerStatus,
  playerTimeLabel,
  countdownLabel,
  effectiveStatus,
  groupBreakdown,
  parseBreakdown,
  playerCancelState,
  playerPaymentStep,
  statusLabel,
  cancelledWithMoney,
  ownerCancelOutcome,
  ownerStatus,
  playerRecordText,
} from "./status";
import { selectCell, selectionTotal, toCells, validSelection, visibleHours, type CellState, type WeekCell } from "./week";

/** One Manila day of cells (Mon 2027-01-04), all with the given states by hour. */
function day(states: Partial<Record<number, CellState>>, fallback: CellState = "available", date = "2027-01-04"): WeekCell[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    slotStart: new Date(Date.UTC(2027, 0, 4, hour - 8)).toISOString(),
    day: date,
    hour,
    state: states[hour] ?? fallback,
    rate: hour < 17 ? 200 : 300,
    isMine: false,
    closedReason: null,
    openPlayId: null,
    spotsLeft: null,
  }));
}

describe("effectiveStatus", () => {
  const now = new Date("2027-01-04T02:00:00Z");
  it("treats a pending booking past its window as auto-accepted", () => {
    expect(effectiveStatus("pending", "2027-01-04T01:59:59Z", now)).toBe("auto_accepted");
    expect(effectiveStatus("pending", "2027-01-04T02:00:00Z", now)).toBe("auto_accepted");
  });
  it("keeps a pending booking inside its window", () => {
    expect(effectiveStatus("pending", "2027-01-04T02:03:00Z", now)).toBe("pending");
  });
  it("leaves other statuses alone", () => {
    expect(effectiveStatus("rejected", "2027-01-04T01:00:00Z", now)).toBe("rejected");
  });
});

describe("labels", () => {
  it("uses player and owner wording", () => {
    expect(statusLabel("pending")).toBe("Waiting for venue");
    expect(statusLabel("pending", "owner")).toBe("Needs response");
    expect(statusLabel("auto_accepted")).toBe("Confirmed");
  });
  it("formats countdowns", () => {
    expect(countdownLabel(272)).toBe("4:32");
    expect(countdownLabel(-5)).toBe("0:00");
  });
  it("formats booking times in Manila, including across midnight", () => {
    expect(bookingTimeLabel("2027-01-04T08:00:00Z", "2027-01-04T10:00:00Z")).toBe("Mon, Jan 4 · 4 PM – 6 PM");
    expect(bookingTimeLabel("2027-01-04T15:00:00Z", "2027-01-04T17:00:00Z")).toBe("Mon, Jan 4 · 11 PM – Tue 1 AM");
    expect(bookingTimeLabel("2027-01-04T15:00:00Z", "2027-01-04T16:00:00Z")).toBe("Mon, Jan 4 · 11 PM – 12 AM");
  });
});

describe("price breakdown", () => {
  it("groups consecutive hours at the same rate", () => {
    const lines = parseBreakdown([
      { start: "2027-01-04T07:00:00+00:00", rate: 200 },
      { start: "2027-01-04T08:00:00+00:00", rate: 200 },
      { start: "2027-01-04T09:00:00+00:00", rate: 300 },
    ]);
    expect(groupBreakdown(lines)).toEqual([
      { from: "2027-01-04T07:00:00+00:00", to: "2027-01-04T09:00:00.000Z", hours: 2, rate: 200 },
      { from: "2027-01-04T09:00:00+00:00", to: "2027-01-04T10:00:00.000Z", hours: 1, rate: 300 },
    ]);
  });
  it("ignores malformed entries", () => {
    expect(parseBreakdown("nope")).toEqual([]);
    expect(parseBreakdown([{ start: "x" }])).toEqual([]);
  });
});

describe("toCells", () => {
  it("sorts rows chronologically and maps unknown states to unavailable", () => {
    const cells = toCells([
      { slot_start: "2027-01-04T01:00:00+00:00", day: "2027-01-04", hour: 9, state: "available", rate: 200, is_mine: false },
      { slot_start: "2027-01-04T00:00:00+00:00", day: "2027-01-04", hour: 8, state: "weird", rate: null, is_mine: false },
    ]);
    expect(cells.map((c) => [c.hour, c.state])).toEqual([
      [8, "unavailable"],
      [9, "available"],
    ]);
  });

  it("keeps Open Play hours with their session and spots left", () => {
    const [cell] = toCells([
      { slot_start: "2027-01-04T10:00:00+00:00", day: "2027-01-04", hour: 18, state: "open_play", rate: 300, is_mine: false, open_play_id: "s1", spots_left: 3 },
    ]);
    expect(cell).toMatchObject({ state: "open_play", openPlayId: "s1", spotsLeft: 3 });
  });

  it("shows Open Play without a session id as booked", () => {
    const [cell] = toCells([
      { slot_start: "2027-01-04T10:00:00+00:00", day: "2027-01-04", hour: 18, state: "open_play", rate: 300, is_mine: false, open_play_id: null, spots_left: null },
    ]);
    expect(cell).toMatchObject({ state: "booked", openPlayId: null, spotsLeft: null });
  });

  it("never selects Open Play hours", () => {
    const cells = day({ 18: "open_play" });
    expect(selectCell(cells, null, 18)).toBeNull();
  });
});

describe("selectCell", () => {
  const cells = day({ 12: "booked" });

  it("starts, extends forward and back, and clears", () => {
    let sel = selectCell(cells, null, 16);
    expect(sel).toEqual({ start: 16, count: 1 });
    sel = selectCell(cells, sel, 18);
    expect(sel).toEqual({ start: 16, count: 3 });
    sel = selectCell(cells, sel, 14);
    expect(sel).toEqual({ start: 14, count: 5 });
    expect(selectCell(cells, { start: 16, count: 1 }, 16)).toBeNull();
  });

  it("starts over instead of extending across a taken hour", () => {
    expect(selectCell(cells, { start: 10, count: 1 }, 14)).toEqual({ start: 14, count: 1 });
  });

  it("starts over from a cell inside a longer selection", () => {
    expect(selectCell(cells, { start: 14, count: 4 }, 15)).toEqual({ start: 15, count: 1 });
  });

  it("drops the first or last hour of a longer selection", () => {
    expect(selectCell(cells, { start: 14, count: 4 }, 17)).toEqual({ start: 14, count: 3 });
    expect(selectCell(cells, { start: 14, count: 4 }, 14)).toEqual({ start: 15, count: 3 });
  });

  it("ignores unavailable cells", () => {
    const sel = { start: 14, count: 1 };
    expect(selectCell(cells, sel, 12)).toBe(sel);
  });

  it("caps the length", () => {
    expect(selectCell(cells, { start: 0, count: 1 }, 11, 4)).toEqual({ start: 11, count: 1 });
  });

  it("continues past midnight into the next day", () => {
    const twoDays = [...day({}), ...day({}, "available", "2027-01-05").map((c) => ({
      ...c,
      slotStart: new Date(new Date(c.slotStart).getTime() + 86_400_000).toISOString(),
    }))];
    const sel = selectCell(twoDays, { start: 23, count: 1 }, 25);
    expect(sel).toEqual({ start: 23, count: 3 });
    expect(selectionTotal(twoDays, sel)).toBe(300 + 200 + 200);
  });

  it("drops a selection that was just taken", () => {
    expect(validSelection(day({ 17: "pending" }), { start: 16, count: 2 })).toBeNull();
    expect(validSelection(cells, { start: 16, count: 2 })).toEqual({ start: 16, count: 2 });
  });
});

describe("closed cells", () => {
  it("keeps the reason, and treats closures outside opening hours as outside", () => {
    const cells = toCells([
      { slot_start: "2027-01-04T02:00:00+00:00", day: "2027-01-04", hour: 10, state: "closed", rate: 200, is_mine: false, closed_reason: "Rain" },
      { slot_start: "2027-01-04T15:00:00+00:00", day: "2027-01-04", hour: 23, state: "closed", rate: null, is_mine: false, closed_reason: "Rain" },
    ]);
    expect(cells.map((c) => [c.state, c.closedReason])).toEqual([
      ["closed", "Rain"],
      ["outside", null],
    ]);
  });
  it("can't be selected", () => {
    expect(selectCell(day({ 10: "closed" }), null, 10)).toBeNull();
  });
});

describe("visibleHours", () => {
  it("spans the earliest opening to the latest closing hour", () => {
    const cells = day(Object.fromEntries([...Array(24).keys()].filter((h) => h < 6 || h >= 22).map((h) => [h, "outside"])));
    expect(visibleHours(cells)).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  });
  it("shows all 24 hours for a 24/7 court", () => {
    expect(visibleHours(day({}))).toHaveLength(24);
  });
  it("falls back to daytime hours when closed all week", () => {
    expect(visibleHours(day({}, "outside"))[0]).toBe(6);
  });
});

describe("playerCancelState", () => {
  const now = new Date("2027-01-04T00:00:00Z");
  const start = "2027-01-05T12:00:00Z"; // 36 hours away
  it("allows confirmed bookings before the cutoff", () => {
    expect(playerCancelState("accepted", start, 24, now)).toEqual({ kind: "can_cancel", until: new Date("2027-01-04T12:00:00Z") });
  });
  it("is too late after the cutoff", () => {
    expect(playerCancelState("auto_accepted", start, 48, now)).toEqual({ kind: "too_late", cutoffAt: new Date("2027-01-03T12:00:00Z") });
  });
  it("always allows a pending request before it starts", () => {
    expect(playerCancelState("pending", start, 168, now)).toEqual({ kind: "can_cancel", until: null });
  });
  it("never allows a confirmed booking at a no-cancellation venue", () => {
    expect(playerCancelState("accepted", start, -1, now)).toEqual({ kind: "no_cancellation" });
  });
  it("still lets a pending request be withdrawn at a no-cancellation venue", () => {
    expect(playerCancelState("pending", start, -1, now)).toEqual({ kind: "can_cancel", until: null });
  });
  it("refuses started or ended bookings", () => {
    expect(playerCancelState("accepted", "2027-01-03T23:00:00Z", 0, now).kind).toBe("not_cancellable");
    expect(playerCancelState("rejected", start, 0, now).kind).toBe("not_cancellable");
  });
});

describe("playerPaymentStep", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const past = "2026-12-10T10:00:00Z";
  const future = "2026-12-10T14:00:00Z";

  it("asks for GCash proof only once a confirmed booking has started", () => {
    expect(playerPaymentStep("accepted", "gcash_qr", "unpaid", future, now)).toBe("after_game");
    expect(playerPaymentStep("auto_accepted", "gcash_qr", "unpaid", past, now)).toBe("send_proof");
    expect(playerPaymentStep("accepted", "gcash_qr", "unpaid", now, now)).toBe("send_proof");
  });

  it("follows the payment status", () => {
    expect(playerPaymentStep("accepted", "gcash_qr", "proof_submitted", past, now)).toBe("waiting");
    expect(playerPaymentStep("accepted", "pay_at_venue", "paid", past, now)).toBe("paid");
    expect(playerPaymentStep("accepted", "pay_at_venue", "unpaid", past, now)).toBe("pay_at_venue");
    expect(playerPaymentStep("accepted", "gcash_qr", "not_applicable", past, now)).toBe("none");
  });

  it("has nothing to pay for requests in progress or cancelled bookings", () => {
    expect(playerPaymentStep("pending", "gcash_qr", "unpaid", future, now)).toBe("after_game");
    expect(playerPaymentStep("cancelled_by_owner", "gcash_qr", "unpaid", past, now)).toBe("none");
    expect(playerPaymentStep("rejected", "pay_at_venue", "unpaid", past, now)).toBe("none");
  });
});

describe("player pages", () => {
  const now = new Date("2027-01-04T06:00:00Z"); // Mon 2 PM in Manila
  const owed = {
    status: "accepted" as const,
    respond_by: null,
    ends_at: "2027-01-03T06:00:00Z",
    payment_method: "gcash_qr" as const,
    payment_status: "unpaid" as const,
    total_amount: 200,
    is_no_show: false,
  };
  it("asks for payment only after a confirmed, unpaid game", () => {
    expect(paymentOwed(owed, now)).toBe(true);
    expect(paymentOwed({ ...owed, ends_at: "2027-01-05T06:00:00Z" }, now)).toBe(false);
    expect(paymentOwed({ ...owed, payment_status: "proof_submitted" }, now)).toBe(false);
    expect(paymentOwed({ ...owed, status: "cancelled_by_owner" }, now)).toBe(false);
  });
  it("stops asking for unrecorded cash after a week", () => {
    const cash = { ...owed, payment_method: "pay_at_venue" as const };
    expect(paymentOwed(cash, now)).toBe(true);
    expect(paymentOwed({ ...cash, ends_at: "2026-12-20T06:00:00Z" }, now)).toBe(false);
  });
  it("says when a game is finished or underway", () => {
    const badge = (start: string, end: string) => playerStatus("accepted", start, end, false, now).label;
    expect(badge("2027-01-04T05:00:00Z", "2027-01-04T07:00:00Z")).toBe("Playing now");
    expect(badge("2027-01-03T05:00:00Z", "2027-01-03T07:00:00Z")).toBe("Played");
    expect(badge("2027-01-05T05:00:00Z", "2027-01-05T07:00:00Z")).toBe("Confirmed");
  });
  it("names today, tomorrow and other years", () => {
    const label = (start: string) => playerTimeLabel(start, new Date(Date.parse(start) + 3600_000), now);
    expect(label("2027-01-04T08:00:00Z")).toBe("Today · 4 PM – 5 PM");
    expect(label("2027-01-05T08:00:00Z")).toBe("Tomorrow · 4 PM – 5 PM");
    expect(label("2026-12-21T08:00:00Z")).toBe("Mon, Dec 21, 2026 · 4 PM – 5 PM");
  });
});

describe("owner's view of a booking", () => {
  const start = "2026-12-15T04:00:00Z"; // 12 PM Manila
  const end = "2026-12-15T06:00:00Z";
  const lines = [
    { start, rate: 250 },
    { start: "2026-12-15T05:00:00Z", rate: 300 },
  ];

  it("says whether a confirmed game has started, finished or been missed", () => {
    expect(ownerStatus("accepted", start, end, false, new Date("2026-12-15T03:00:00Z")).label).toBe("Accepted");
    expect(ownerStatus("accepted", start, end, false, new Date("2026-12-15T04:30:00Z")).label).toBe("Playing now");
    expect(ownerStatus("auto_accepted", start, end, false, new Date("2026-12-15T07:00:00Z")).label).toBe("Played");
    expect(ownerStatus("accepted", start, end, true, new Date("2026-12-15T07:00:00Z")).label).toBe("No-show");
    expect(ownerStatus("cancelled_by_owner", start, end, false).label).toBe("Cancelled by you");
  });

  it("charges only the full hours played when a game is ended", () => {
    expect(ownerCancelOutcome(start, lines, new Date("2026-12-15T04:05:00Z"))).toEqual({ endsEarly: false });
    expect(ownerCancelOutcome(start, lines, new Date("2026-12-15T05:05:00Z"))).toEqual({
      endsEarly: true,
      cut: new Date("2026-12-15T05:00:00Z"),
      hours: 1,
      charged: 250,
    });
  });

  it("keeps a record of money on cancelled bookings only", () => {
    expect(cancelledWithMoney("cancelled_by_player", "paid")).toBe(true);
    expect(cancelledWithMoney("cancelled_by_owner", "proof_submitted")).toBe(true);
    expect(cancelledWithMoney("cancelled_by_owner", "unpaid")).toBe(false);
    expect(cancelledWithMoney("accepted", "paid")).toBe(false);
  });

  it("says when the unpaid count includes the booking being read", () => {
    expect(playerRecordText({ noShows: 0, unpaidPast: 1 }, true)).toBe("1 unpaid past booking (including this one)");
  });
});
