import { describe, expect, it } from "bun:test";
import { normalizeAuthApiError } from "../src/lib/auth/api";

describe("auth api error normalization", () => {
  it("uses explicit message from server shape", () => {
    const message = normalizeAuthApiError({
      message: "Invalid credentials",
    });

    expect(message).toBe("Invalid credentials");
  });

  it("uses nested error message when available", () => {
    const message = normalizeAuthApiError({
      error: {
        message: "Email already in use",
      },
    });

    expect(message).toBe("Email already in use");
  });

  it("falls back to generic safe message", () => {
    const message = normalizeAuthApiError({
      reason: "unknown",
    });

    expect(message).toBe("Something went wrong. Please try again.");
  });
});
