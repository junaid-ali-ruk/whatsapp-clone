# server

# Setup

Follow these steps to run [Elysia.js](https://elysiajs.com) under [Bun](https://bun.sh):

1. Install dependencies
   ```bash
   bun install
   ```
2. Configure environment in `server/.env`:
   ```env
   DATABASE_URL=postgres://...
   APP_ORIGIN=http://localhost:5173
   RESEND_API_KEY=re_...
   RESEND_FROM_EMAIL=no-reply@resend.dev
   PORT=8080
   ```
3. Bootstrap database schema (explicit, one-time per environment)
   ```bash
   bun run db:bootstrap
   ```
4. Start the server
   ```bash
   bun run start
   ```

# API Endpoints

- `POST /api/auth/register`
- `POST /api/auth/resend-registration-code`
- `POST /api/auth/verify-registration`
- `POST /api/auth/login`
- `POST /api/auth/forgot-password`
- `POST /api/auth/verify-reset-code`
- `POST /api/auth/reset-password`
- `GET /api/auth/me`
- `POST /api/auth/logout`
