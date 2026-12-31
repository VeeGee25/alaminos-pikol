import { describe, expect, it } from "vitest";
import type { WeekCell } from "../bookings/week";
import { manilaDateHourToUtc } from "../time";
import {
  buildColumnCells,
  cellKind,
  countBookings,
  monthRange,
  shiftMonth,
  summarizeDay,
  visibleHours,
  type CalBooking,
  type GridColumn,
} from "./calendar";

const MON = "2026-12-14";
const TUE = "2026-12-15";

/** 24 cells for a date: open 6 AM–midnight at ₱200, available. */
function day(date: string, open: [number, number] = [6, 24]): WeekCell[] {
  return Array.from({ length: 24 }, (_, hour) => {
    const isOpen = hour >= open[0] && hour < open[1];
    return {
      slotStart: manilaDateHourToUtc(date, hour).toISOString(),
      day: date,
      hour,
      state: isOpen ? "available" : "outside",
      rate: isOpen ? 200 : null,
      isMine: false,
      closedReason: null,
      openPlayId: null,
      spotsLeft: null,
    } satisfies WeekCell;
  });
}

function booking(id: string, date: string, from: number, hours: number, extra: Partial<CalBooking> = {}): CalBooking {
  return {
    id,
    courtId: "c1",
    startsAt: manilaDateHourToUtc(date, from).toISOString(),
    endsAt: new Date(manilaDateHourToUtc(date, from).getTime() + hours * 3_600_000).toISOString(),
    status: "accepted",
    playerName: "Rita",
    isOpenPlay: false,
    paymentStatus: "unpaid",
    ...extra,
  };
}

describe("buildColumnCells", () => {
  it("attaches a booking to each of its hours and marks only the first", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [booking("b1", MON, 17, 2)]);
    expect(cells).toHaveLength(24);
    expect(cells[17].booking?.id).toBe("b1");
    expect(cells[18].booking?.id).toBe("b1");
    expect(cells[19].booking).toBeNull();
    expect(cells.filter((c) => c.isBookingStart).map((c) => c.hour)).toEqual([17]);
  });

  it("ignores bookings on other courts", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [booking("b1", MON, 17, 1, { courtId: "c2" })]);
    expect(cells[17].booking).toBeNull();
  });

  it("starts a back-to-back booking as a new block", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [booking("b1", MON, 17, 1), booking("b2", MON, 18, 1)]);
    expect(cells[17].isBookingStart).toBe(true);
    expect(cells[18].isBookingStart).toBe(true);
  });

  it("shows a booking past midnight again at the top of the next day", () => {
    const b = booking("late", MON, 23, 2);
    const week = [...day(MON), ...day(TUE, [0, 24])];
    const mon = buildColumnCells(week, MON, "c1", [b]);
    const tue = buildColumnCells(week, TUE, "c1", [b]);
    expect(mon[23].isBookingStart).toBe(true);
    expect(tue[0].booking?.id).toBe("late");
    expect(tue[0].isBookingStart).toBe(true);
    expect(tue[1].booking).toBeNull();
  });

  it("fills hours missing from the week as outside", () => {
    const cells = buildColumnCells([], MON, "c1", []);
    expect(cells.every((c) => c.state === "outside" && c.rate === null)).toBe(true);
  });
});

describe("visibleHours", () => {
  const col = (cells: WeekCell[], date: string, bookings: CalBooking[] = []): GridColumn => ({
    key: date,
    label: date,
    courtId: "c1",
    cells: buildColumnCells(cells, date, "c1", bookings),
  });

  it("spans the earliest opening to the latest open hour across columns", () => {
    const hours = visibleHours([col(day(MON, [8, 20]), MON), col(day(TUE, [6, 22]), TUE)]);
    expect(hours[0]).toBe(6);
    expect(hours.at(-1)).toBe(21);
  });

  it("falls back to 6 AM–10 PM when nothing is open", () => {
    const hours = visibleHours([col([], MON)]);
    expect(hours[0]).toBe(6);
    expect(hours.at(-1)).toBe(21);
  });
});

describe("cellKind", () => {
  it("tells pending, Open Play and confirmed bookings apart", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [
      booking("p", MON, 8, 1, { status: "pending" }),
      booking("o", MON, 9, 1, { isOpenPlay: true }),
      booking("a", MON, 10, 1, { status: "auto_accepted" }),
    ]);
    expect([cellKind(cells[8]), cellKind(cells[9]), cellKind(cells[10]), cellKind(cells[11])]).toEqual([
      "pending",
      "open_play",
      "booking",
      "available",
    ]);
  });

  it("tells reservations taken outside the app from app bookings", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [booking("x", MON, 8, 2, { isExternal: true })]);
    expect([cellKind(cells[8]), cellKind(cells[9]), cellKind(cells[10])]).toEqual(["external", "external", "available"]);
  });

  it("shows past open hours as past and past closed hours as outside", () => {
    const cells = day(MON).map((c) => ({ ...c, state: "past" as const }));
    const grid = buildColumnCells(cells, MON, "c1", []);
    expect(cellKind(grid[10])).toBe("past");
    expect(cellKind(grid[2])).toBe("outside");
  });
});

describe("countBookings", () => {
  it("counts each booking once, even across midnight in the week view", () => {
    const late = booking("late", MON, 23, 2);
    const week = [...day(MON), ...day(TUE, [0, 24])];
    const columns: GridColumn[] = [MON, TUE].map((d) => ({
      key: d,
      label: d,
      courtId: "c1",
      cells: buildColumnCells(week, d, "c1", [late, booking("p", TUE, 9, 1, { status: "pending" })]),
    }));
    expect(countBookings(columns)).toEqual({ confirmed: 1, pending: 1, openPlay: 0 });
  });
});

describe("month view", () => {
  it("covers every week the month touches", () => {
    expect(monthRange("2026-12-14")).toEqual({
      first: "2026-12-01",
      last: "2026-12-31",
      weekStarts: ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"],
    });
  });

  it("steps to the 1st of the neighbouring month, across years", () => {
    expect(shiftMonth("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth("2026-03-31", -1)).toBe("2026-02-01");
  });

  it("summarizes a day's bookings and hours", () => {
    const cells = buildColumnCells(day(MON), MON, "c1", [booking("b1", MON, 17, 2), booking("b2", MON, 9, 1)]);
    const summary = summarizeDay(cells);
    expect(summary.entries.map((c) => c.booking?.id)).toEqual(["b2", "b1"]);
    expect(summary.bookedHours).toBe(3);
    expect(summary.closed).toBe(false);
  });

  it("marks a day closed only when no open hour is left", () => {
    const closed = day(MON).map((c) => (c.state === "available" ? { ...c, state: "closed" as const } : c));
    expect(summarizeDay(buildColumnCells(closed, MON, "c1", [])).closed).toBe(true);
    expect(summarizeDay(buildColumnCells(day(MON), MON, "c1", [])).closed).toBe(false);
  });
});
