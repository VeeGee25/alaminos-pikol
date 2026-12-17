/** The admin's e-mail that owners also share their sheet with, so it can be filled in for them. */
export const ADMIN_SHEET_EMAIL = "admin.picklehub@gmail.com";

/** The ChatGPT instructions for filling one venue's Reservations tab from the rest of its sheet. */
export function chatGptPrompt(sheetUrl: string, courts: string[]): string {
  return `Open this Google Sheet: ${sheetUrl}

It has the venue's existing booking schedule in one or more tabs, and an empty tab named "Reservations". Copy every booking into the "Reservations" tab so the app can read it.

The Reservations tab has these columns, header in row 1:
A Date | B Start | C End | D Court | E Name | F Notes | G Status | H ID

Rules:
- Put one booking per row, starting at the first empty row (row 2 if the tab is empty). One booking = one person reserving one court for a period of time.
- Date (A): write it as YYYY-MM-DD, for example 2026-05-19. If a tab has no year, use the year in the tab name or nearby cells.
- Start (B) and End (C): whole hours only, written like 5:00 AM and 7:00 AM. If a booking starts or ends on the half hour, round the start down and the end up and put the original time in Notes. An end of midnight is 12:00 AM.
- Court (D): use exactly one of these names, character for character: ${courts.map((c) => `"${c}"`).join(", ")}. Map the sheet's own labels onto them. If a booking covers several courts, make one row per court.
- Name (E): the person who booked, as written in the sheet. Notes (F): anything else useful, or leave it empty. No phone numbers.
- Leave Status (G) and ID (H) empty. The app fills them in.
- Skip titles, headers, totals, empty cells and cancelled bookings. Do not invent bookings. If you can't read a row, leave it out and list it for me at the end.
- Do not change, move or delete anything in the other tabs, and do not change row 1 of the Reservations tab.

When you are done, tell me how many bookings you added and which rows you skipped and why.`;
}
