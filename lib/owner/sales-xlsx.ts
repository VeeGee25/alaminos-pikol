/**
 * The sales report as a formatted Excel workbook: a printable summary sheet
 * and a sheet listing every booking.
 */

import ExcelJS from "exceljs";
import { formatManila, manilaDateString } from "../time";
import { byCourt, byDate, PERIOD_LABELS, SALE_STATUS_LABELS, totals, type Group, type Period, type PeriodRange, type SaleLine } from "./sales";

export interface ReportDetails {
  period: Period | "custom";
  /** Break sales down by month rather than by date. A year always is. */
  monthly?: boolean;
  range: PeriodRange;
  venueLabel: string;
  ownerName: string;
  generatedAt: Date;
}

// Excel colours are ARGB; these are the site's brand colours.
const GREEN = "FF1F6B45";
const GREEN_DARK = "FF143F2A";
const GREEN_LIGHT = "FFDCEFE3";
const STRIPE = "FFFAF6EC";
const LINE = "FFE8E1CF";
const MUTED = "FF5F6B64";
const WHITE = "FFFFFFFF";

const PESO = '"₱"#,##0.00';
const FONT = "Calibri";
const COLUMNS = 7;

const fill = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = { style: "thin" as const, color: { argb: LINE } };
const BOX = { top: thin, bottom: thin, left: thin, right: thin };

/** A Manila calendar date as an Excel date (Excel has no time zones). */
const excelDate = (date: string) => new Date(`${date}T00:00:00Z`);

const printSetup = (orientation: "portrait" | "landscape"): Partial<ExcelJS.PageSetup> => ({
  paperSize: 9, // A4
  orientation,
  fitToPage: true,
  fitToWidth: 1,
  fitToHeight: 0,
  horizontalCentered: true,
  margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.7, header: 0.3, footer: 0.3 },
});

/** The title band at the top of each sheet. */
function titleBand(sheet: ExcelJS.Worksheet, columns: number, title: string, subtitle: string) {
  const rows = [
    { text: title, size: 18, bold: true, height: 34 },
    { text: subtitle, size: 11, bold: false, height: 20 },
  ];
  for (const r of rows) {
    const row = sheet.addRow([r.text]);
    sheet.mergeCells(row.number, 1, row.number, columns);
    row.height = r.height;
    const cell = row.getCell(1);
    cell.font = { name: FONT, size: r.size, bold: r.bold, color: { argb: WHITE } };
    cell.fill = fill(GREEN_DARK);
    cell.alignment = { vertical: "middle", indent: 1 };
  }
  sheet.addRow([]);
}

function headerRow(row: ExcelJS.Row, columns: number) {
  row.height = 22;
  for (let c = 1; c <= columns; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: WHITE } };
    cell.fill = fill(GREEN);
    cell.border = BOX;
    cell.alignment = { vertical: "middle", horizontal: c === 1 ? "left" : "center", wrapText: true };
  }
}

function bodyRow(row: ExcelJS.Row, columns: number, index: number) {
  for (let c = 1; c <= columns; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT, size: 10 };
    cell.border = BOX;
    cell.alignment = { vertical: "middle" };
    if (index % 2 === 1) cell.fill = fill(STRIPE);
  }
}

function totalRow(row: ExcelJS.Row, columns: number) {
  row.height = 20;
  for (let c = 1; c <= columns; c++) {
    const cell = row.getCell(c);
    cell.font = { name: FONT, size: 10, bold: true, color: { argb: GREEN_DARK } };
    cell.fill = fill(GREEN_LIGHT);
    cell.border = { ...BOX, top: { style: "medium", color: { argb: GREEN } } };
    cell.alignment = { vertical: "middle" };
  }
}

function sectionTitle(sheet: ExcelJS.Worksheet, text: string) {
  const row = sheet.addRow([text]);
  row.height = 20;
  row.getCell(1).font = { name: FONT, size: 12, bold: true, color: { argb: GREEN_DARK } };
  for (let c = 1; c <= COLUMNS; c++) row.getCell(c).border = { bottom: { style: "medium", color: { argb: GREEN } } };
}

function breakdown(sheet: ExcelJS.Worksheet, title: string, firstColumn: string, groups: Group[], total: Group) {
  sectionTitle(sheet, title);
  headerRow(sheet.addRow([firstColumn, "Bookings", "Hours", "Paid", "Unpaid / Upcoming", "Sheets upcoming", "Total sales"]), COLUMNS);

  const values = (g: Group) => [g.label, g.bookings, g.hours, g.paid, (Math.round(g.unpaid * 100) + Math.round(g.upcoming * 100)) / 100, g.sheet, g.total];
  const money = (row: ExcelJS.Row) => {
    for (let c = 4; c <= COLUMNS; c++) row.getCell(c).numFmt = PESO;
  };

  groups.forEach((g, i) => {
    const row = sheet.addRow(values(g));
    bodyRow(row, COLUMNS, i);
    money(row);
  });
  if (groups.length === 0) {
    const row = sheet.addRow(["No bookings in this period."]);
    sheet.mergeCells(row.number, 1, row.number, COLUMNS);
    bodyRow(row, COLUMNS, 0);
  }
  const row = sheet.addRow(values(total));
  totalRow(row, COLUMNS);
  money(row);
  sheet.addRow([]);
}

function summarySheet(book: ExcelJS.Workbook, lines: SaleLine[], d: ReportDetails) {
  const sheet = book.addWorksheet("Summary", { pageSetup: printSetup("portrait"), views: [{ showGridLines: false }] });
  sheet.columns = [28, 11, 9, 15, 17, 15, 16].map((width) => ({ width }));
  const t = totals(lines);
  const periodName = d.period === "custom" ? "Custom range" : `${PERIOD_LABELS[d.period]} report`;
  const monthly = d.monthly || d.period === "year";

  titleBand(sheet, COLUMNS, "SALES REPORT", `${periodName} · ${d.range.label}`);

  const facts: Array<[string, string]> = [
    ["Venue", d.venueLabel],
    ["Reporting period", d.range.label],
    ["Prepared for", d.ownerName],
    ["Date generated", formatManila(d.generatedAt, "MMMM d, yyyy · h:mm a")],
    ["Currency", "Philippine Peso (PHP)"],
  ];
  for (const [label, value] of facts) {
    const row = sheet.addRow([label, value]);
    sheet.mergeCells(row.number, 2, row.number, COLUMNS);
    row.getCell(1).font = { name: FONT, size: 10, color: { argb: MUTED } };
    row.getCell(2).font = { name: FONT, size: 10, bold: true };
  }
  sheet.addRow([]);

  sectionTitle(sheet, "Summary");
  const figures: Array<[string, number, string]> = [
    ["Paid", t.paid, "Payment confirmed, plus past Google Sheets bookings"],
    ["Unpaid", t.unpaid, "Played, payment not yet confirmed"],
    ["Upcoming", t.upcoming, "Confirmed, not yet played"],
    ["Google Sheets, upcoming", t.sheet, "Priced from court rates; not yet played"],
  ];
  const first = sheet.rowCount + 1;
  figures.forEach(([label, amount, note], i) => {
    const row = sheet.addRow([label, note, "", "", "", "", amount]);
    sheet.mergeCells(row.number, 2, row.number, COLUMNS - 1);
    bodyRow(row, COLUMNS, i);
    row.getCell(2).font = { name: FONT, size: 9, italic: true, color: { argb: MUTED } };
    row.getCell(COLUMNS).numFmt = PESO;
  });
  const grand = sheet.addRow(["TOTAL SALES", "", "", "", "", "", { formula: `SUM(G${first}:G${sheet.rowCount})`, result: t.total }]);
  sheet.mergeCells(grand.number, 2, grand.number, COLUMNS - 1);
  totalRow(grand, COLUMNS);
  grand.height = 26;
  grand.getCell(1).font = { name: FONT, size: 12, bold: true, color: { argb: GREEN_DARK } };
  grand.getCell(COLUMNS).font = { name: FONT, size: 13, bold: true, color: { argb: GREEN_DARK } };
  grand.getCell(COLUMNS).numFmt = PESO;
  sheet.addRow([]);

  const overall: Group = { label: "Total", ...t };
  breakdown(sheet, monthly ? "Sales by month" : "Sales by date", monthly ? "Month" : "Date", byDate(lines, monthly ? "year" : "day"), overall);
  breakdown(sheet, "Sales by court", "Venue · Court", byCourt(lines), overall);

  const note = sheet.addRow([
    "Sales are counted on the day each booking starts. Pending requests, cancellations, unpaid no-shows and venue-hosted Open Play are not included in the amounts.",
  ]);
  sheet.mergeCells(note.number, 1, note.number, COLUMNS);
  note.height = 28;
  note.getCell(1).font = { name: FONT, size: 9, italic: true, color: { argb: MUTED } };
  note.getCell(1).alignment = { wrapText: true, vertical: "top" };

  // Signature lines for the printed copy.
  sheet.addRow([]);
  sheet.addRow([]);
  const signature = sheet.addRow(["Prepared by", "", "", "", "Approved by"]);
  const lineRow = sheet.addRow([]);
  lineRow.height = 30;
  const caption = sheet.addRow(["Signature over printed name / Date", "", "", "", "Signature over printed name / Date"]);
  for (const c of [1, 5]) {
    signature.getCell(c).font = { name: FONT, size: 10, bold: true };
    caption.getCell(c).font = { name: FONT, size: 9, color: { argb: MUTED } };
  }
  for (const c of [1, 5, 6, 7]) lineRow.getCell(c).border = { bottom: { style: "thin", color: { argb: MUTED } } };

  sheet.headerFooter.oddFooter = "&L&8Generated by Alaminos Pikol&R&8Page &P of &N";
}

const DETAIL_HEADERS = ["Date", "Start", "End", "Venue", "Court", "Name", "Hours", "Amount", "Counted in sales", "Status", "Payment method", "GCash reference"];

function bookingsSheet(book: ExcelJS.Workbook, lines: SaleLine[], d: ReportDetails) {
  const columns = DETAIL_HEADERS.length;
  const sheet = book.addWorksheet("Bookings", { pageSetup: printSetup("landscape") });
  sheet.columns = [13, 9, 9, 22, 14, 24, 7, 13, 14, 34, 16, 20].map((width) => ({ width }));

  titleBand(sheet, columns, "BOOKING DETAILS", `${d.venueLabel} · ${d.range.label}`);
  const header = sheet.addRow(DETAIL_HEADERS);
  headerRow(header, columns);
  // The column names stay on screen and repeat on every printed page.
  sheet.views = [{ state: "frozen", ySplit: header.number, showGridLines: false }];
  sheet.pageSetup.printTitlesRow = `${header.number}:${header.number}`;
  sheet.headerFooter.oddFooter = "&L&8Generated by Alaminos Pikol&R&8Page &P of &N";

  if (lines.length === 0) {
    const row = sheet.addRow(["No bookings in this period."]);
    sheet.mergeCells(row.number, 1, row.number, columns);
    bodyRow(row, columns, 0);
    return;
  }

  lines.forEach((l, i) => {
    const counted = l.status === "no_show" || l.status === "open_play" ? 0 : (l.amount ?? 0);
    // Text cells are never read as formulas, so names need no escaping.
    const row = sheet.addRow([
      excelDate(manilaDateString(l.startsAt)),
      formatManila(l.startsAt, "h:mm a"),
      formatManila(l.endsAt, "h:mm a"),
      l.venueName,
      l.courtName,
      l.customer,
      l.hours,
      l.amount,
      counted,
      SALE_STATUS_LABELS[l.status],
      l.paymentMethod,
      l.reference ?? "",
    ]);
    bodyRow(row, columns, i);
    row.getCell(1).numFmt = "mmm d, yyyy";
    row.getCell(1).alignment = { vertical: "middle", horizontal: "left" };
    row.getCell(8).numFmt = PESO;
    row.getCell(9).numFmt = PESO;
  });

  const first = header.number + 1;
  const last = sheet.rowCount;
  sheet.autoFilter = { from: { row: header.number, column: 1 }, to: { row: last, column: columns } };
  const t = totals(lines);
  // SUBTOTAL, so the figures follow whatever the filter shows.
  const row = sheet.addRow([
    "TOTAL",
    "",
    "",
    "",
    "",
    "",
    { formula: `SUBTOTAL(9,G${first}:G${last})`, result: t.hours },
    "",
    { formula: `SUBTOTAL(9,I${first}:I${last})`, result: t.total },
  ]);
  totalRow(row, columns);
  row.getCell(9).numFmt = PESO;
}

export async function salesXlsx(lines: SaleLine[], details: ReportDetails): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  book.creator = "Alaminos Pikol";
  book.created = details.generatedAt;
  summarySheet(book, lines, details);
  bookingsSheet(book, lines, details);
  return (await book.xlsx.writeBuffer()) as ArrayBuffer;
}
