# Auth Frontend Design (React Router + Elysia-ready)

## Goal
Transform `client/concept.tsx` into a scalable, secure, multi-page authentication frontend with route-based screens and backend-ready boundaries for Elysia integration.

## Scope
- Build route-based auth screens:
  - `/auth/login`
  - `/auth/register`
  - `/auth/forgot-password`
  - `/auth/verify`
- Keep motion-driven transitions and lucide-based visual affordances.
- Add typed validation and API client boundaries to avoid tight coupling with backend implementation details.

## Architecture
- **Router layer**: React Router v7 Data Mode (`createBrowserRouter`) with screen-level `action` handlers.
- **UI layer**: page components with shared auth layout and reusable form controls.
- **Domain layer**: `validation` helpers to sanitize input and enforce constraints before network calls.
- **Data layer**: typed `api/auth` module with consistent error normalization and `credentials: "include"` support.

## Security and Reliability
- Trim/sanitize names and email before submission.
- Password policy validation before network request.
- OTP digit-only normalization.
- Generic error messaging from backend failures (avoid leaking internals).
- No localStorage token handling in frontend route code.

## Backend Readiness for Elysia
- Centralized `API_BASE_URL` from `VITE_API_URL` (default `http://localhost:8080`).
- Endpoint paths centralized in one module for easy Elysia route alignment.
- API response parser supports common Elysia-style JSON error shapes.

## Non-goals
- Implementing backend endpoints in this task.
- Session management beyond frontend submission + redirect flow.
