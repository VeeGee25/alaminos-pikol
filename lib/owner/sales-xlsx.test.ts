import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { manilaDateHourToUtc } from "../time";
import { periodRange, type SaleLine } from "./sales";
import { salesXlsx } from "./sales-xlsx";

function line(extra: Partial<SaleLine> = {}): SaleLine {
  return {
    startsAt: manilaDateHourToUtc("2026-12-14", 17).toISOString(),
    endsAt: manilaDateHourToUtc("2026-12-14", 18).toISOString(),
    venueName: "Kitchen Line",
    courtName: "Court 1",
    customer: "Rita",
    hours: 1,
    amount: 200,
    status: "paid",
    paymentMethod: "Pay at the venue",
    ...extra,
  };
}

async function build(lines: SaleLine[]) {
  const data = await salesXlsx(lines, {
    period: "month",
    range: periodRange("month", "2026-12-14"),
    venueLabel: "All venues",
    ownerName: "Owner",
    generatedAt: manilaDateHourToUtc("2026-12-14", 20),
  });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(data);
  return book;
}

describe("salesXlsx", () => {
  it("has a summary and a bookings sheet whose totals leave out no-shows", async () => {
    const book = await build([line(), line({ status: "no_show" }), line({ customer: "=1+1" })]);
    expect(book.worksheets.map((s) => s.name)).toEqual(["Summary", "Bookings"]);

    const sheet = book.getWorksheet("Bookings")!;
    expect(sheet.getCell("F7").value).toBe("=1+1");
    expect(sheet.getCell("F7").type).toBe(ExcelJS.ValueType.String);
    expect(sheet.getCell("I8").value).toMatchObject({ result: 400 });
  });

  it("still builds when the period is empty", async () => {
    const book = await build([]);
    expect(book.getWorksheet("Bookings")!.getCell("A5").value).toBe("No bookings in this period.");
  });
});
