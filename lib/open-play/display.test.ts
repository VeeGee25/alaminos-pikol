import { describe, expect, it } from "vitest";
import { canHostOpenPlay, openPlaySessionState, pricePerPersonLabel, spotsLabel, viewerAction, choiceDates,
  suggestedTitle,
} from "./display";

const now = new Date("2027-01-04T02:00:00Z");
const later = "2027-01-05T10:00:00Z";
const laterEnd = "2027-01-05T12:00:00Z";

describe("canHostOpenPlay", () => {
  it("allows a confirmed upcoming booking without a session", () => {
    expect(canHostOpenPlay("accepted", later, false, now)).toBe(true);
    expect(canHostOpenPlay("auto_accepted", later, false, now)).toBe(true);
  });
  it("refuses pending, cancelled, started or already-open bookings", () => {
    expect(canHostOpenPlay("pending", later, false, now)).toBe(false);
    expect(canHostOpenPlay("cancelled_by_player", later, false, now)).toBe(false);
    expect(canHostOpenPlay("accepted", "2027-01-04T01:00:00Z", false, now)).toBe(false);
    expect(canHostOpenPlay("accepted", later, true, now)).toBe(false);
  });
});

describe("openPlaySessionState", () => {
  it("follows the booking's time", () => {
    expect(openPlaySessionState("open", later, laterEnd, now)).toBe("open");
    expect(openPlaySessionState("full", later, laterEnd, now)).toBe("full");
    expect(openPlaySessionState("open", "2027-01-04T01:00:00Z", "2027-01-04T03:00:00Z", now)).toBe("started");
    expect(openPlaySessionState("full", "2027-01-03T01:00:00Z", "2027-01-03T03:00:00Z", now)).toBe("completed");
  });
  it("keeps cancelled sessions cancelled", () => {
    expect(openPlaySessionState("cancelled", "2027-01-03T01:00:00Z", "2027-01-03T03:00:00Z", now)).toBe("cancelled");
  });
});

describe("viewerAction", () => {
  const anon = { signedIn: false, isHost: false, isJoined: false };
  const player = { signedIn: true, isHost: false, isJoined: false };
  it("asks guests to log in and players to join an open session", () => {
    expect(viewerAction("open", anon)).toBe("login");
    expect(viewerAction("open", player)).toBe("join");
  });
  it("lets people in the session leave, even when it's full", () => {
    expect(viewerAction("full", { ...player, isJoined: true })).toBe("leave");
  });
  it("offers nothing on full, started or cancelled sessions to others", () => {
    expect(viewerAction("full", player)).toBe("none");
    expect(viewerAction("started", { ...player, isJoined: true })).toBe("none");
    expect(viewerAction("cancelled", player)).toBe("none");
  });
  it("shows the host their own view", () => {
    expect(viewerAction("open", { ...player, isHost: true })).toBe("host");
  });
});

describe("labels", () => {
  it("describes spots and price", () => {
    expect(spotsLabel(3, 8)).toBe("3 of 8 spots left");
    expect(spotsLabel(0, 8)).toBe("Full");
    expect(pricePerPersonLabel(0)).toBe("Free");
    expect(pricePerPersonLabel(150)).toBe("₱150 each");
  });
});

describe("closed sessions", () => {
  it("offers no join, but lets joined players leave", () => {
    expect(viewerAction("closed", { signedIn: true, isHost: false, isJoined: false })).toBe("none");
    expect(viewerAction("closed", { signedIn: true, isHost: false, isJoined: true })).toBe("leave");
  });
});

describe("choiceDates", () => {
  it("covers the coming weekend, or what is left of it", () => {
    expect(choiceDates("today", "2027-01-01")).toEqual(["2027-01-01"]);
    expect(choiceDates("tomorrow", "2027-01-01")).toEqual(["2027-01-02"]);
    expect(choiceDates("weekend", "2027-01-01")).toEqual(["2027-01-02", "2027-01-03"]); // Friday
    expect(choiceDates("weekend", "2027-01-02")).toEqual(["2027-01-02", "2027-01-03"]); // Saturday
    expect(choiceDates("weekend", "2027-01-03")).toEqual(["2027-01-03"]); // Sunday
  });
});


describe("suggestedTitle", () => {
  it("names the Manila weekday and part of day", () => {
    expect(suggestedTitle("2027-01-06T10:00:00Z")).toBe("Wednesday evening game");
    expect(suggestedTitle("2027-01-05T23:00:00Z")).toBe("Wednesday morning game");
    expect(suggestedTitle("2027-01-06T05:00:00Z")).toBe("Wednesday afternoon game");
  });
});
