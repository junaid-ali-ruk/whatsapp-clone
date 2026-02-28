export type RegisterInput = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
};

export type RegisterRequest = Pick<
  RegisterInput,
  "firstName" | "lastName" | "email" | "password"
>;

export type LoginInput = {
  email: string;
  password: string;
};

export type ForgotPasswordInput = {
  email: string;
};

export type VerifyCodeInput = {
  email: string;
  code: string;
};

export type ResetPasswordInput = {
  password: string;
  confirmPassword: string;
};

export type ResetPasswordRequest = Pick<ResetPasswordInput, "password">;

export type VerifyFlow = "register" | "reset";

export type RegisterField =
  | "firstName"
  | "lastName"
  | "email"
  | "password"
  | "confirmPassword"
  | "acceptTerms";

export type LoginField = "email" | "password";

export type ForgotPasswordField = "email";

export type VerifyField = "email" | "code";

export type ResetPasswordField = "password" | "confirmPassword";

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

export type ApiSuccessResponse = {
  message?: string;
};

export type AuthenticatedUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
};

export type AuthProfileResponse = {
  user: AuthenticatedUser;
};
