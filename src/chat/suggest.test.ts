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

  it("always offers something, even with no interests", () => {
    expect(suggestOpeners([], [])).toHaveLength(2);
  });
});

describe("normaliseMessage", () => {
  it("collapses spacing but keeps paragraphs", () => {
    expect(normaliseMessage("  hi   there \n\n\n\n how   are you  ")).toBe(
      "hi there \n\n how are you",
    );
  });
});
