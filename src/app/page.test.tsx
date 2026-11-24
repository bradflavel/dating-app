import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WelcomeHero } from "./welcome-hero";

describe("Welcome hero", () => {
  it("renders the main heading", () => {
    render(<WelcomeHero />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Dating, done respectfully." }),
    ).toBeDefined();
  });
});
