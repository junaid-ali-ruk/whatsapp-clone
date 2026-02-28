import type {
  AuthProfileResponse,
  ApiSuccessResponse,
  ForgotPasswordInput,
  LoginInput,
  RegisterRequest,
  ResetPasswordRequest,
  VerifyCodeInput,
} from "./types";

type ErrorLikeRecord = Record<string, unknown>;

type ImportMetaWithEnv = ImportMeta & {
  env?: {
    VITE_API_URL?: string;
  };
};

const env = (import.meta as ImportMetaWithEnv).env;

export const API_BASE_URL = (env?.VITE_API_URL ?? "http://localhost:8080").replace(
  /\/+$/,
  "",
);

export const AUTH_ENDPOINTS = {
  login: "/api/auth/login",
  register: "/api/auth/register",
  resendRegistrationCode: "/api/auth/resend-registration-code",
  verifyRegistrationCode: "/api/auth/verify-registration",
  forgotPassword: "/api/auth/forgot-password",
  verifyResetCode: "/api/auth/verify-reset-code",
  resetPassword: "/api/auth/reset-password",
  me: "/api/auth/me",
  logout: "/api/auth/logout",
} as const;

export class AuthApiRequestError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.name = "AuthApiRequestError";
    this.status = status;
    this.payload = payload;
  }
}

export function normalizeAuthApiError(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error !== "object" || error === null) {
    return "Something went wrong. Please try again.";
  }

  const payload = error as ErrorLikeRecord;

  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }

  if (
    typeof payload.error === "object" &&
    payload.error !== null &&
    typeof (payload.error as ErrorLikeRecord).message === "string"
  ) {
    return (payload.error as ErrorLikeRecord).message as string;
  }

  if (Array.isArray(payload.errors) && payload.errors.length > 0) {
    const firstError = payload.errors[0];
    if (typeof firstError === "string") {
      return firstError;
    }
    if (
      typeof firstError === "object" &&
      firstError !== null &&
      typeof (firstError as ErrorLikeRecord).message === "string"
    ) {
      return (firstError as ErrorLikeRecord).message as string;
    }
  }

  return "Something went wrong. Please try again.";
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return {};
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { message: "Invalid server response." };
  }
}

async function postAuth<TBody extends object, TResponse>(
  endpoint: string,
  payload: TBody,
): Promise<TResponse> {
  return requestAuth<TResponse>(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function requestAuth<TResponse>(
  endpoint: string,
  init: RequestInit,
): Promise<TResponse> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: "include",
      ...init,
      headers,
    });
  } catch (error) {
    throw new AuthApiRequestError(
      "Cannot connect to server. Please make sure backend is running.",
      0,
      error,
    );
  }

  const data = await readJson(response);
  if (!response.ok) {
    throw new AuthApiRequestError(normalizeAuthApiError(data), response.status, data);
  }

  return data as TResponse;
}

export async function registerAccount(
  payload: RegisterRequest,
): Promise<ApiSuccessResponse> {
  return postAuth<RegisterRequest, ApiSuccessResponse>(
    AUTH_ENDPOINTS.register,
    payload,
  );
}

export async function loginAccount(
  payload: LoginInput,
): Promise<ApiSuccessResponse> {
  return postAuth<LoginInput, ApiSuccessResponse>(AUTH_ENDPOINTS.login, payload);
}

export async function requestPasswordReset(
  payload: ForgotPasswordInput,
): Promise<ApiSuccessResponse> {
  return postAuth<ForgotPasswordInput, ApiSuccessResponse>(
    AUTH_ENDPOINTS.forgotPassword,
    payload,
  );
}

export async function verifyAccountCode(
  payload: VerifyCodeInput,
): Promise<ApiSuccessResponse> {
  return postAuth<VerifyCodeInput, ApiSuccessResponse>(
    AUTH_ENDPOINTS.verifyRegistrationCode,
    payload,
  );
}

export async function resendRegistrationCode(
  payload: ForgotPasswordInput,
): Promise<ApiSuccessResponse> {
  return postAuth<ForgotPasswordInput, ApiSuccessResponse>(
    AUTH_ENDPOINTS.resendRegistrationCode,
    payload,
  );
}

export async function verifyPasswordResetCode(
  payload: VerifyCodeInput,
): Promise<ApiSuccessResponse> {
  return postAuth<VerifyCodeInput, ApiSuccessResponse>(
    AUTH_ENDPOINTS.verifyResetCode,
    payload,
  );
}

export async function resetPassword(
  payload: ResetPasswordRequest,
): Promise<ApiSuccessResponse> {
  return postAuth<ResetPasswordRequest, ApiSuccessResponse>(
    AUTH_ENDPOINTS.resetPassword,
    payload,
  );
}

export async function fetchAuthProfile(): Promise<AuthProfileResponse> {
  return requestAuth<AuthProfileResponse>(AUTH_ENDPOINTS.me, {
    method: "GET",
  });
}

export async function logoutAccount(): Promise<ApiSuccessResponse> {
  return requestAuth<ApiSuccessResponse>(AUTH_ENDPOINTS.logout, {
    method: "POST",
    body: JSON.stringify({}),
  });
}
