import { describe, expect, it, vi } from "vitest";
import { parseRows } from "./parse";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({}) }));

describe("templateCells", () => {
  it("produces cells the sheet parser reads back, including an end at midnight", async () => {
    const { templateCells } = await import("./ai-convert");
    const courts = [{ id: "c1", name: "Court 1" }];
    const cells = templateCells({ date: "2027-01-04", start_hour: 22, end_hour: 24, court: "Court 1", name: "Rita", notes: "" });
    const { rows, errors } = parseRows([["Date", "Start", "End", "Court", "Name", "Notes", "Status"], cells], courts);
    expect(errors).toEqual([]);
    expect(rows[0].courtId).toBe("c1");
    expect(Date.parse(rows[0].endsAt) - Date.parse(rows[0].startsAt)).toBe(2 * 3_600_000);
  });
});
