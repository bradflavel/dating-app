// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { normaliseMessage, suggestOpeners } = await import("./data");

describe("suggestOpeners", () => {
  it("starts from shared interests, then theirs", () => {
    expect(
      suggestOpeners(["Hiking", "Jazz"], ["Hiking", "Jazz", "Pottery", "Chess"]).slice(0, 3),
    ).toEqual([
      "I see you're into Hiking too. What got you into it?",
      "I've never really tried Pottery. What do you enjoy about it?",
      "Another Jazz fan! Any recommendations?",
    ]);
  });

  it("uses a different interest for each idea, so they don't overlap", () => {
    const ideas = suggestOpeners(["Hiking", "Jazz"], ["Hiking", "Jazz", "Pottery", "Chess"]);
    expect(ideas.filter((i) => i.includes("Hiking"))).toHaveLength(1);
    expect(ideas.filter((i) => i.includes("Chess"))).toHaveLength(1);
    expect(new Set(ideas).size).toBe(ideas.length);
  });

  it("always offers something, even with no interests", () => {
    expect(suggestOpeners([], []).length).toBeGreaterThanOrEqual(6);
  });
});

describe("normaliseMessage", () => {
  it("collapses spacing but keeps paragraphs", () => {
    expect(normaliseMessage("  hi   there \n\n\n\n how   are you  ")).toBe(
      "hi there \n\n how are you",
    );
  });
});
