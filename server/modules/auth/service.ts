import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db } from "../../db/client";
import {
  authSessions,
  passwordResetTokens,
  users,
  verificationCodes,
  type UserRecord,
} from "../../db/schema";
import { sendVerificationEmail } from "../../lib/email";
import {
  PASSWORD_RESET_TOKEN_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  VERIFICATION_TTL_MINUTES,
  expiresInMinutes,
  expiresInSeconds,
  generateId,
  generateSessionToken,
  generateVerificationCode,
  hashPassword,
  normalizeEmail,
  sha256Hex,
  verifyPassword,
} from "../../lib/security";

const EMAIL_VERIFICATION_PURPOSE = "email_verification";
const PASSWORD_RESET_PURPOSE = "password_reset";
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const OTP_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const OTP_ISSUE_LIMIT_PER_WINDOW = 5;
const OTP_VERIFY_LIMIT_PER_WINDOW = 20;
const OTP_BUCKET_TTL_BUFFER_MS = 60 * 1000;
const OTP_BUCKET_CLEANUP_INTERVAL = 200;
const FORGOT_PASSWORD_MIN_RESPONSE_MS = 450;

type OtpRateLimitBucket = {
  count: number;
  resetAt: number;
};

const otpIssueBuckets = new Map<string, OtpRateLimitBucket>();
const otpVerifyBuckets = new Map<string, OtpRateLimitBucket>();
let otpBucketOpCount = 0;

export type PublicUser = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
};

export class AuthServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "AuthServiceError";
    this.statusCode = statusCode;
  }
}

type RegisterInput = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
};

type LoginInput = {
  email: string;
  password: string;
};

type VerifyInput = {
  email: string;
  code: string;
};

type SessionResult = {
  token: string;
  user: PublicUser;
};

type CodePurpose = typeof EMAIL_VERIFICATION_PURPOSE | typeof PASSWORD_RESET_PURPOSE;

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const normalizedEmail = normalizeEmail(email);
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);
  return existing[0] ?? null;
}

function cleanupOtpBuckets(buckets: Map<string, OtpRateLimitBucket>, now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt + OTP_BUCKET_TTL_BUFFER_MS < now) {
      buckets.delete(key);
    }
  }
}

function consumeOtpRateLimit(
  buckets: Map<string, OtpRateLimitBucket>,
  key: string,
  limit: number,
  windowMs: number,
): { limited: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  otpBucketOpCount += 1;
  if (otpBucketOpCount % OTP_BUCKET_CLEANUP_INTERVAL === 0) {
    cleanupOtpBuckets(buckets, now);
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + windowMs,
    });

    return {
      limited: false,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= limit) {
    return {
      limited: true,
      retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count += 1;
  buckets.set(key, existing);

  return {
    limited: false,
    retryAfterSeconds: Math.ceil((existing.resetAt - now) / 1000),
  };
}

function buildOtpBucketKey(email: string, purpose: CodePurpose): string {
  return `${purpose}:${normalizeEmail(email)}`;
}

async function ensureMinimumDuration(startedAt: number, minimumMs: number): Promise<void> {
  const elapsed = Date.now() - startedAt;
  if (elapsed >= minimumMs) {
    return;
  }

  await Bun.sleep(minimumMs - elapsed);
}

function validatePasswordOrThrow(password: string): void {
  if (password.length < 8) {
    throw new AuthServiceError("Password must be at least 8 characters long.", 400);
  }
  if (!/[A-Z]/.test(password)) {
    throw new AuthServiceError("Password must include an uppercase letter.", 400);
  }
  if (!/[a-z]/.test(password)) {
    throw new AuthServiceError("Password must include a lowercase letter.", 400);
  }
  if (!/[0-9]/.test(password)) {
    throw new AuthServiceError("Password must include a number.", 400);
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    throw new AuthServiceError("Password must include a special character.", 400);
  }
}

export class AuthService {
  private enforceOtpIssueRateLimit(email: string, purpose: CodePurpose): void {
    const bucketKey = buildOtpBucketKey(email, purpose);
    const result = consumeOtpRateLimit(
      otpIssueBuckets,
      bucketKey,
      OTP_ISSUE_LIMIT_PER_WINDOW,
      OTP_RATE_LIMIT_WINDOW_MS,
    );

    if (result.limited) {
      throw new AuthServiceError(
        `Too many OTP requests. Please wait ${result.retryAfterSeconds} seconds and try again.`,
        429,
      );
    }
  }

  private enforceOtpVerifyRateLimit(email: string, purpose: CodePurpose): void {
    const bucketKey = buildOtpBucketKey(email, purpose);
    const result = consumeOtpRateLimit(
      otpVerifyBuckets,
      bucketKey,
      OTP_VERIFY_LIMIT_PER_WINDOW,
      OTP_RATE_LIMIT_WINDOW_MS,
    );

    if (result.limited) {
      throw new AuthServiceError(
        "Too many verification attempts. Please wait and try again.",
        429,
      );
    }
  }

  private async maybeThrottleCodeIssue(userId: string, purpose: CodePurpose): Promise<boolean> {
    const latestCode = await db
      .select({
        createdAt: verificationCodes.createdAt,
      })
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.purpose, purpose),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1);

    const row = latestCode[0];
    if (!row) {
      return false;
    }

    const diffSeconds = (Date.now() - row.createdAt.getTime()) / 1000;
    return diffSeconds < OTP_RESEND_COOLDOWN_SECONDS;
  }

  private async createAndSendCode(
    user: Pick<UserRecord, "id" | "email" | "firstName">,
    purpose: CodePurpose,
    throttle: boolean,
    enforceIssueRateLimit = true,
  ): Promise<void> {
    if (enforceIssueRateLimit) {
      this.enforceOtpIssueRateLimit(user.email, purpose);
    }

    if (throttle) {
      const throttled = await this.maybeThrottleCodeIssue(user.id, purpose);
      if (throttled) {
        return;
      }
    }

    await db
      .delete(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, user.id),
          eq(verificationCodes.purpose, purpose),
          isNull(verificationCodes.consumedAt),
        ),
      );

    const code = generateVerificationCode();
    const codeHash = await sha256Hex(`${user.id}:${purpose}:${code}`);

    await db.insert(verificationCodes).values({
      id: generateId(),
      userId: user.id,
      purpose,
      codeHash,
      attemptCount: 0,
      expiresAt: expiresInMinutes(VERIFICATION_TTL_MINUTES),
      consumedAt: null,
      createdAt: new Date(),
    });

    const emailResult = await sendVerificationEmail({
      to: user.email,
      firstName: user.firstName,
      code,
      expiresInMinutes: VERIFICATION_TTL_MINUTES,
    });

    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[DEV OTP] purpose=${purpose} email=${user.email} code=${code} expiresIn=${VERIFICATION_TTL_MINUTES}m`,
      );
    }

    if (!emailResult.delivered) {
      console.error(
        `[EMAIL SEND FAILED] purpose=${purpose} email=${user.email} reason=${emailResult.reason ?? "unknown"}`,
      );
      throw new AuthServiceError(
        "Could not deliver verification code email. Please try again later.",
        502,
      );
    }
  }

  private async consumeCode(
    input: VerifyInput,
    purpose: CodePurpose,
  ): Promise<UserRecord> {
    this.enforceOtpVerifyRateLimit(input.email, purpose);

    const user = await findUserByEmail(input.email);
    if (!user) {
      throw new AuthServiceError("Invalid or expired verification code.", 400);
    }

    const now = new Date();
    const codeHash = await sha256Hex(`${user.id}:${purpose}:${input.code}`);

    const codeRows = await db
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, user.id),
          eq(verificationCodes.purpose, purpose),
          isNull(verificationCodes.consumedAt),
          gt(verificationCodes.expiresAt, now),
        ),
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1);

    const codeRow = codeRows[0];
    if (!codeRow) {
      throw new AuthServiceError("Invalid or expired verification code.", 400);
    }

    if (codeRow.codeHash !== codeHash) {
      const nextAttempts = codeRow.attemptCount + 1;
      await db
        .update(verificationCodes)
        .set({
          attemptCount: nextAttempts,
          consumedAt: nextAttempts >= MAX_OTP_ATTEMPTS ? now : null,
        })
        .where(eq(verificationCodes.id, codeRow.id));
      throw new AuthServiceError("Invalid or expired verification code.", 400);
    }

    await db
      .update(verificationCodes)
      .set({ consumedAt: now })
      .where(eq(verificationCodes.id, codeRow.id));

    return user;
  }

  async register(input: RegisterInput): Promise<void> {
    validatePasswordOrThrow(input.password);

    const normalizedEmail = normalizeEmail(input.email);
    const existing = await findUserByEmail(normalizedEmail);
    if (existing) {
      throw new AuthServiceError("An account with this email already exists.", 409);
    }

    const userId = generateId();
    const now = new Date();
    const passwordHash = await hashPassword(input.password);

    await db.insert(users).values({
      id: userId,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizedEmail,
      passwordHash,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    });

    await this.createAndSendCode(
      { id: userId, email: normalizedEmail, firstName: input.firstName.trim() },
      EMAIL_VERIFICATION_PURPOSE,
      false,
    );
  }

  async requestRegistrationCode(email: string): Promise<void> {
    this.enforceOtpIssueRateLimit(email, EMAIL_VERIFICATION_PURPOSE);

    const user = await findUserByEmail(email);
    if (!user || user.emailVerified) {
      return;
    }

    await this.createAndSendCode(user, EMAIL_VERIFICATION_PURPOSE, true, false);
  }

  async verifyRegistrationCode(input: VerifyInput): Promise<void> {
    const user = await this.consumeCode(input, EMAIL_VERIFICATION_PURPOSE);
    await db
      .update(users)
      .set({
        emailVerified: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
  }

  async login(input: LoginInput): Promise<SessionResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      throw new AuthServiceError("Invalid email or password.", 401);
    }

    const isValidPassword = await verifyPassword(input.password, user.passwordHash);
    if (!isValidPassword) {
      throw new AuthServiceError("Invalid email or password.", 401);
    }

    if (!user.emailVerified) {
      await this.createAndSendCode(
        {
          id: user.id,
          email: user.email,
          firstName: user.firstName,
        },
        EMAIL_VERIFICATION_PURPOSE,
        true,
      );
      throw new AuthServiceError(
        "Email not verified. We sent an OTP code to your email.",
        403,
      );
    }

    const token = generateSessionToken();
    const tokenHash = await sha256Hex(token);
    const expiresAt = expiresInSeconds(SESSION_TTL_SECONDS);

    await db.insert(authSessions).values({
      id: generateId(),
      userId: user.id,
      tokenHash,
      expiresAt,
      createdAt: new Date(),
    });

    return { token, user: toPublicUser(user) };
  }

  async requestPasswordResetCode(email: string): Promise<void> {
    const startedAt = Date.now();

    try {
      this.enforceOtpIssueRateLimit(email, PASSWORD_RESET_PURPOSE);

      const user = await findUserByEmail(email);
      if (!user) {
        return;
      }

      await this.createAndSendCode(user, PASSWORD_RESET_PURPOSE, true, false);
    } catch (error) {
      if (error instanceof AuthServiceError && error.statusCode === 502) {
        console.error("Failed to send password reset OTP:", error.message);
        return;
      }

      throw error;
    } finally {
      await ensureMinimumDuration(startedAt, FORGOT_PASSWORD_MIN_RESPONSE_MS);
    }
  }

  async verifyPasswordResetCode(input: VerifyInput): Promise<string> {
    const user = await this.consumeCode(input, PASSWORD_RESET_PURPOSE);
    const resetToken = generateSessionToken();
    const tokenHash = await sha256Hex(`reset:${resetToken}`);

    await db
      .delete(passwordResetTokens)
      .where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.consumedAt)));

    await db.insert(passwordResetTokens).values({
      id: generateId(),
      userId: user.id,
      tokenHash,
      expiresAt: expiresInSeconds(PASSWORD_RESET_TOKEN_TTL_SECONDS),
      consumedAt: null,
      createdAt: new Date(),
    });

    return resetToken;
  }

  async resetPasswordWithToken(resetToken: string, newPassword: string): Promise<void> {
    validatePasswordOrThrow(newPassword);
    const now = new Date();
    const tokenHash = await sha256Hex(`reset:${resetToken}`);

    const tokenRows = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.consumedAt),
          gt(passwordResetTokens.expiresAt, now),
        ),
      )
      .limit(1);

    const tokenRow = tokenRows[0];
    if (!tokenRow) {
      throw new AuthServiceError("Invalid or expired reset session.", 401);
    }

    const passwordHash = await hashPassword(newPassword);

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, updatedAt: now })
        .where(eq(users.id, tokenRow.userId));

      await tx
        .update(passwordResetTokens)
        .set({ consumedAt: now })
        .where(eq(passwordResetTokens.id, tokenRow.id));

      await tx.delete(authSessions).where(eq(authSessions.userId, tokenRow.userId));

      await tx
        .delete(verificationCodes)
        .where(
          and(
            eq(verificationCodes.userId, tokenRow.userId),
            eq(verificationCodes.purpose, PASSWORD_RESET_PURPOSE),
          ),
        );
    });
  }

  async resolveUserBySessionToken(token: string): Promise<PublicUser | null> {
    const tokenHash = await sha256Hex(token);
    const now = new Date();

    const result = await db
      .select({
        user: users,
      })
      .from(authSessions)
      .innerJoin(users, eq(authSessions.userId, users.id))
      .where(
        and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)),
      )
      .limit(1);

    const row = result[0];
    if (!row) {
      return null;
    }

    return toPublicUser(row.user);
  }

  async logout(sessionToken: string): Promise<void> {
    const tokenHash = await sha256Hex(sessionToken);
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
  }
}

export const authService = new AuthService();
