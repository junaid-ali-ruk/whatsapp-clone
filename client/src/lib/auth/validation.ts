import type {
  FieldErrors,
  ForgotPasswordField,
  ForgotPasswordInput,
  LoginField,
  LoginInput,
  RegisterField,
  RegisterInput,
  ResetPasswordField,
  ResetPasswordInput,
  VerifyCodeInput,
  VerifyField,
} from "./types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PASSWORD_POLICY = {
  minLength: 8,
  upper: /[A-Z]/,
  lower: /[a-z]/,
  digit: /[0-9]/,
  symbol: /[^A-Za-z0-9]/,
};

function validatePasswordAgainstPolicy(password: string): string | null {
  if (password.length < PASSWORD_POLICY.minLength) {
    return "Password must be at least 8 characters long.";
  }
  if (!PASSWORD_POLICY.upper.test(password)) {
    return "Password must include an uppercase letter.";
  }
  if (!PASSWORD_POLICY.lower.test(password)) {
    return "Password must include a lowercase letter.";
  }
  if (!PASSWORD_POLICY.digit.test(password)) {
    return "Password must include a number.";
  }
  if (!PASSWORD_POLICY.symbol.test(password)) {
    return "Password must include a special character.";
  }

  return null;
}

export function sanitizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function sanitizeRegisterInput(input: RegisterInput): RegisterInput {
  return {
    ...input,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: sanitizeEmail(input.email),
  };
}

export function validateRegisterInput(
  input: RegisterInput,
): FieldErrors<RegisterField> {
  const value = sanitizeRegisterInput(input);
  const errors: FieldErrors<RegisterField> = {};

  if (!value.firstName) {
    errors.firstName = "First name is required.";
  }

  if (!value.lastName) {
    errors.lastName = "Last name is required.";
  }

  if (!EMAIL_PATTERN.test(value.email)) {
    errors.email = "Enter a valid email address.";
  }

  const passwordError = validatePasswordAgainstPolicy(value.password);
  if (passwordError) {
    errors.password = passwordError;
  }

  if (value.password !== value.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (!value.acceptTerms) {
    errors.acceptTerms = "Please accept the terms to continue.";
  }

  return errors;
}

export function validateLoginInput(input: LoginInput): FieldErrors<LoginField> {
  const errors: FieldErrors<LoginField> = {};
  const email = sanitizeEmail(input.email);

  if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (!input.password.trim()) {
    errors.password = "Password is required.";
  }

  return errors;
}

export function validateForgotPasswordInput(
  input: ForgotPasswordInput,
): FieldErrors<ForgotPasswordField> {
  const errors: FieldErrors<ForgotPasswordField> = {};
  if (!EMAIL_PATTERN.test(sanitizeEmail(input.email))) {
    errors.email = "Enter a valid email address.";
  }
  return errors;
}

export function validateOtpCode(code: string): string | null {
  if (!/^\d{6}$/.test(code.trim())) {
    return "Enter the 6-digit code.";
  }
  return null;
}

export function validateVerifyInput(
  input: VerifyCodeInput,
): FieldErrors<VerifyField> {
  const errors: FieldErrors<VerifyField> = {};
  if (!EMAIL_PATTERN.test(sanitizeEmail(input.email))) {
    errors.email = "Enter a valid email address.";
  }
  const otpError = validateOtpCode(input.code);
  if (otpError) {
    errors.code = otpError;
  }
  return errors;
}

export function validateResetPasswordInput(
  input: ResetPasswordInput,
): FieldErrors<ResetPasswordField> {
  const errors: FieldErrors<ResetPasswordField> = {};
  const passwordError = validatePasswordAgainstPolicy(input.password);

  if (passwordError) {
    errors.password = passwordError;
  }

  if (input.password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}
