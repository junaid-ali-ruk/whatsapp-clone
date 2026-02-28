import "dotenv/config";
import { Elysia, t } from "elysia";
import { pool } from "./db/client";
import {
  buildClearedPasswordResetCookie,
  buildClearedSessionCookie,
  buildPasswordResetCookie,
  buildSessionCookie,
  PASSWORD_RESET_COOKIE_NAME,
  readCookieValue,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "./lib/security";
import { checkRateLimit } from "./lib/rate-limit";
import { authService, AuthServiceError } from "./modules/auth/service";
import { chatService, ChatServiceError } from "./modules/chat/service";

const PORT = Number(process.env.PORT ?? 8080);
const APP_ORIGIN = process.env.APP_ORIGIN ?? "http://localhost:5173";

async function requireAuthenticatedUser(
  request: Request,
  set: any,
) {
  const sessionToken = readCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME,
  );

  if (!sessionToken) {
    set.status = 401;
    return null;
  }

  const user = await authService.resolveUserBySessionToken(sessionToken);
  if (!user) {
    set.status = 401;
    set.headers["Set-Cookie"] = buildClearedSessionCookie();
    return null;
  }

  return user;
}

const app = new Elysia()
  .onBeforeHandle(({ request, set }) => {
    const limitResult = checkRateLimit(request);
    if (!limitResult) {
      return;
    }

    set.headers["X-RateLimit-Limit"] = String(limitResult.limit);
    set.headers["X-RateLimit-Remaining"] = String(limitResult.remaining);
    set.headers["Retry-After"] = String(limitResult.retryAfterSeconds);

    if (limitResult.limited) {
      set.status = 429;
      return {
        message: "Too many requests. Please try again later.",
      };
    }
  })
  .onAfterHandle(({ set }) => {
    set.headers["Access-Control-Allow-Origin"] = APP_ORIGIN;
    set.headers["Access-Control-Allow-Credentials"] = "true";
    set.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    set.headers["Access-Control-Allow-Methods"] =
      "GET, POST, PUT, PATCH, DELETE, OPTIONS";
    set.headers["Vary"] = "Origin";
  })
  .onError(({ code, error, set }) => {
    set.headers["Access-Control-Allow-Origin"] = APP_ORIGIN;
    set.headers["Access-Control-Allow-Credentials"] = "true";
    set.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
    set.headers["Access-Control-Allow-Methods"] =
      "GET, POST, PUT, PATCH, DELETE, OPTIONS";
    set.headers["Vary"] = "Origin";

    if (code === "NOT_FOUND") {
      set.status = 404;
      return { message: "Route not found." };
    }

    if (error instanceof AuthServiceError) {
      set.status = error.statusCode;
      return { message: error.message };
    }

    if (error instanceof ChatServiceError) {
      set.status = error.statusCode;
      return { message: error.message };
    }

    console.error(error);
    set.status = 500;
    return { message: "Internal server error." };
  })
  .options("/api/*", ({ set }) => {
    set.status = 204;
    return "";
  })
  .get("/", () => ({ status: "ok" }))
  .post(
    "/api/auth/register",
    async ({ body }) => {
      await authService.register(body);
      return { message: "Registration successful. Verification code sent." };
    },
    {
      body: t.Object({
        firstName: t.String({ minLength: 1, maxLength: 100 }),
        lastName: t.String({ minLength: 1, maxLength: 100 }),
        email: t.String({ format: "email" }),
        password: t.String({ minLength: 8, maxLength: 128 }),
      }),
    },
  )
  .post(
    "/api/auth/login",
    async ({ body, set }) => {
      const session = await authService.login(body);
      set.headers["Set-Cookie"] = buildSessionCookie(
        session.token,
        SESSION_TTL_SECONDS,
      );

      return {
        message: "Signed in successfully.",
        user: session.user,
      };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        password: t.String({ minLength: 1, maxLength: 128 }),
      }),
    },
  )
  .post(
    "/api/auth/resend-registration-code",
    async ({ body }) => {
      await authService.requestRegistrationCode(body.email);
      return {
        message: "If an account exists for this email, a code has been sent.",
      };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
      }),
    },
  )
  .post(
    "/api/auth/verify-registration",
    async ({ body }) => {
      await authService.verifyRegistrationCode(body);
      return { message: "Email verified successfully." };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        code: t.String({ pattern: "^[0-9]{6}$" }),
      }),
    },
  )
  .post(
    "/api/auth/forgot-password",
    async ({ body }) => {
      await authService.requestPasswordResetCode(body.email);
      return {
        message: "If an account exists for this email, a code has been sent.",
      };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
      }),
    },
  )
  .post(
    "/api/auth/verify-reset-code",
    async ({ body, set }) => {
      const resetToken = await authService.verifyPasswordResetCode(body);
      set.headers["Set-Cookie"] = buildPasswordResetCookie(resetToken);
      return { message: "Code verified. You can now set a new password." };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        code: t.String({ pattern: "^[0-9]{6}$" }),
      }),
    },
  )
  .post(
    "/api/auth/reset-password",
    async ({ body, request, set }) => {
      const resetToken = readCookieValue(
        request.headers.get("cookie"),
        PASSWORD_RESET_COOKIE_NAME,
      );

      if (!resetToken) {
        set.status = 401;
        set.headers["Set-Cookie"] = buildClearedPasswordResetCookie();
        return { message: "Reset session expired. Please verify code again." };
      }

      try {
        await authService.resetPasswordWithToken(resetToken, body.password);
      } catch (error) {
        if (error instanceof AuthServiceError && error.statusCode === 401) {
          set.headers["Set-Cookie"] = buildClearedPasswordResetCookie();
        }
        throw error;
      }

      set.headers["Set-Cookie"] = buildClearedPasswordResetCookie();
      return { message: "Password updated successfully." };
    },
    {
      body: t.Object({
        password: t.String({ minLength: 8, maxLength: 128 }),
      }),
    },
  )
  .get("/api/auth/me", async ({ request, set }) => {
    const sessionToken = readCookieValue(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME,
    );

    if (!sessionToken) {
      set.status = 401;
      return { message: "Unauthorized." };
    }

    const user = await authService.resolveUserBySessionToken(sessionToken);
    if (!user) {
      set.status = 401;
      set.headers["Set-Cookie"] = buildClearedSessionCookie();
      return { message: "Unauthorized." };
    }

    return { user };
  })
  .post("/api/auth/logout", async ({ request, set }) => {
    const sessionToken = readCookieValue(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME,
    );

    if (sessionToken) {
      await authService.logout(sessionToken);
    }

    set.headers["Set-Cookie"] = buildClearedSessionCookie();
    return { message: "Signed out successfully." };
  })
  .get("/api/chat/conversations", async ({ request, set }) => {
    const user = await requireAuthenticatedUser(request, set);
    if (!user) {
      return { message: "Unauthorized." };
    }

    const conversations = await chatService.listConversations(user.id);
    return { conversations };
  })
  .post(
    "/api/chat/direct/start",
    async ({ request, body, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      const conversation = await chatService.startDirectConversation(user.id, body.email);
      return { conversation };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
      }),
    },
  )
  .post(
    "/api/chat/groups",
    async ({ request, body, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      const conversation = await chatService.createGroupConversation(
        user.id,
        body.name,
        body.memberEmails,
      );

      return { conversation };
    },
    {
      body: t.Object({
        name: t.String({ minLength: 2, maxLength: 80 }),
        memberEmails: t.Array(t.String({ format: "email" }), {
          minItems: 1,
          maxItems: 50,
        }),
      }),
    },
  )
  .post(
    "/api/chat/groups/:conversationId/invite",
    async ({ request, params, body, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      await chatService.inviteGroupMember(user.id, params.conversationId, body.email);
      return { message: "User invited successfully." };
    },
    {
      params: t.Object({
        conversationId: t.String({ minLength: 1 }),
      }),
      body: t.Object({
        email: t.String({ format: "email" }),
      }),
    },
  )
  .get(
    "/api/chat/conversations/:conversationId/messages",
    async ({ request, params, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      const messages = await chatService.listConversationMessages(user.id, params.conversationId);
      return { messages };
    },
    {
      params: t.Object({
        conversationId: t.String({ minLength: 1 }),
      }),
    },
  )
  .post(
    "/api/chat/conversations/:conversationId/messages",
    async ({ request, params, body, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      const message = await chatService.sendMessage(user.id, params.conversationId, body.content);
      return { message };
    },
    {
      params: t.Object({
        conversationId: t.String({ minLength: 1 }),
      }),
      body: t.Object({
        content: t.String({ minLength: 1, maxLength: 4000 }),
      }),
    },
  )
  .get(
    "/api/chat/users/:userId/profile",
    async ({ request, params, set }) => {
      const user = await requireAuthenticatedUser(request, set);
      if (!user) {
        return { message: "Unauthorized." };
      }

      const profile = await chatService.getUserProfile(user.id, params.userId);
      return { profile };
    },
    {
      params: t.Object({
        userId: t.String({ minLength: 1 }),
      }),
    },
  )
  .all("*", ({ set }) => {
    set.status = 404;
    return { message: "Route not found." };
  })
  .listen(PORT);

console.log(`Listening on ${app.server?.url ?? `http://localhost:${PORT}`}`);

const shutdown = async () => {
  await pool.end();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
