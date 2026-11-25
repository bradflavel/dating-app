// @vitest-environment node
import { describe, expect, it } from "vitest";
import { daysUntil, turnFor } from "./turns";

const DAY = 24 * 60 * 60 * 1000;
const start = new Date("2026-11-20T10:00:00Z");
const after = (days: number) => new Date(start.getTime() + days * DAY);

describe("turnFor", () => {
  it("is nobody's turn before anyone writes", () => {
    expect(turnFor("me", null, null)).toEqual({ kind: "none" });
  });

  it("is the turn of whoever didn't send the last message", () => {
    const last = { senderId: "them", at: start };
    expect(turnFor("me", last, null, after(1))).toMatchObject({ kind: "mine", nudge: false });
    expect(turnFor("them", last, null, after(1))).toMatchObject({ kind: "theirs", nudge: false });
  });

  it("nudges only the person whose turn it is, from day 3", () => {
    const last = { senderId: "them", at: start };
    expect(turnFor("me", last, null, after(2.9)).kind === "mine").toBe(true);
    expect(turnFor("me", last, null, after(2.9))).toMatchObject({ nudge: false });
    expect(turnFor("me", last, null, after(3))).toMatchObject({ nudge: true });
    expect(turnFor("them", last, null, after(5))).toMatchObject({ nudge: false });
  });

  it("closes 7 days into a turn, or 14 if busy was used during this turn", () => {
    const last = { senderId: "them", at: start };
    expect(turnFor("me", last, null)).toMatchObject({ closesAt: after(7), busy: false });
    const busy = turnFor("me", last, after(4), after(5));
    expect(busy).toMatchObject({
      closesAt: after(14),
      busy: true,
      nudge: false,
      daysWaiting: 5,
      daysLeft: 9,
    });
    // Busy from an earlier turn doesn't carry over.
    expect(turnFor("me", last, after(-2))).toMatchObject({ closesAt: after(7), busy: false });
  });
});

describe("daysUntil", () => {
  it("rounds up and never goes negative", () => {
    expect(daysUntil(after(7), after(3))).toBe(4);
    expect(daysUntil(after(7), after(6.5))).toBe(1);
    expect(daysUntil(after(7), after(8))).toBe(0);
  });
});
