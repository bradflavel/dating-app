import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SignInButton } from "./sign-in-button";

describe("SignInButton", () => {
  it("explains that sign-ups are closed when a new account is refused", () => {
    render(<SignInButton failure="SIGNUPS_CLOSED" />);
    expect(screen.getByText(/Sign-ups aren't open yet/)).toBeDefined();
  });

  it("falls back to a general message for other failures", () => {
    render(<SignInButton failure="something_else" />);
    expect(screen.getByText("Sign-in didn't finish. Please try again.")).toBeDefined();
  });
});
