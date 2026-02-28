import { describe, expect, it } from "bun:test";
import {
  sanitizeRegisterInput,
  validateOtpCode,
  validateRegisterInput,
} from "../src/lib/auth/validation";

describe("auth validation", () => {
  it("sanitizes register input before submit", () => {
    const sanitized = sanitizeRegisterInput({
      firstName: "  Junaid  ",
      lastName: "  Ali ",
      email: "  USER@Example.COM ",
      password: "Abcd1234!",
      confirmPassword: "Abcd1234!",
      acceptTerms: true,
    });

    expect(sanitized.firstName).toBe("Junaid");
    expect(sanitized.lastName).toBe("Ali");
    expect(sanitized.email).toBe("user@example.com");
  });

  it("returns field errors for weak register payload", () => {
    const result = validateRegisterInput({
      firstName: "",
      lastName: "",
      email: "bad-email",
      password: "123",
      confirmPassword: "124",
      acceptTerms: false,
    });

    expect(result.firstName).toBeString();
    expect(result.lastName).toBeString();
    expect(result.email).toBeString();
    expect(result.password).toBeString();
    expect(result.confirmPassword).toBeString();
    expect(result.acceptTerms).toBeString();
  });

  it("accepts a strong register payload", () => {
    const result = validateRegisterInput({
      firstName: "Junaid",
      lastName: "Ali",
      email: "junaid@example.com",
      password: "StrongPass123!",
      confirmPassword: "StrongPass123!",
      acceptTerms: true,
    });

    expect(Object.keys(result)).toHaveLength(0);
  });

  it("validates otp as six numeric digits", () => {
    expect(validateOtpCode("123456")).toBeNull();
    expect(validateOtpCode("12345")).toBeString();
    expect(validateOtpCode("12a456")).toBeString();
  });
});
