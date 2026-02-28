# Auth Multi-Page Frontend Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Deliver a production-ready multi-page auth frontend using React Router v7 data APIs, lucide-react, and motion/react, with a clean API boundary for Elysia backend integration.

**Architecture:** Use route modules with `action` handlers for all form submissions, reusable auth UI components for consistency, and dedicated domain utilities for validation/sanitization plus API error normalization.

**Tech Stack:** React 19, TypeScript, React Router v7, Tailwind CSS v4, lucide-react, motion/react, Bun.

---

### Task 1: Add failing tests for auth domain contracts

**Files:**
- Create: `client/tests/auth-validation.test.ts`
- Create: `client/tests/auth-api.test.ts`

**Step 1: Write failing tests**
- Add tests for:
  - Email/name sanitization
  - Register form validation
  - OTP validation
  - API error normalization

**Step 2: Run tests to verify failure**
- Run: `bun test`
- Expected: FAIL due to missing modules/functions.

### Task 2: Implement minimal auth domain layer to pass tests

**Files:**
- Create: `client/src/lib/auth/types.ts`
- Create: `client/src/lib/auth/validation.ts`
- Create: `client/src/lib/auth/api.ts`

**Step 1: Implement minimal code**
- Define payload and response types.
- Implement validation/sanitization helpers.
- Implement API wrapper and error normalizer.

**Step 2: Run tests to verify pass**
- Run: `bun test`
- Expected: PASS for new domain tests.

### Task 3: Implement router and auth pages

**Files:**
- Modify: `client/src/App.tsx`
- Create: `client/src/router.tsx`
- Create: `client/src/routes/AuthLayout.tsx`
- Create: `client/src/routes/LoginPage.tsx`
- Create: `client/src/routes/RegisterPage.tsx`
- Create: `client/src/routes/ForgotPasswordPage.tsx`
- Create: `client/src/routes/VerifyCodePage.tsx`
- Create: `client/src/routes/AppPlaceholderPage.tsx`
- Create: `client/src/components/auth/AuthCard.tsx`
- Create: `client/src/components/auth/AuthInput.tsx`
- Create: `client/src/components/auth/OtpInput.tsx`

**Step 1: Implement route tree**
- Add `createBrowserRouter` with dedicated paths for each screen and route actions.

**Step 2: Implement pages**
- Login, register, forgot-password, verify-code pages with `<Form method="post">`.
- Use motion transitions and lucide icons.

**Step 3: Wire action handlers**
- Parse `FormData`, validate with domain helpers, call typed API wrapper, and return typed action data or redirects.

### Task 4: Wire app bootstrap and run verification

**Files:**
- Modify: `client/src/main.tsx` (only if necessary)
- Modify: `client/src/index.css` (only if necessary)

**Step 1: Ensure app renders router provider**
- Keep strict mode and global styles intact.

**Step 2: Run validation commands**
- Run: `bun test`
- Run: `bun run build`
- Run: `bun run lint`

**Step 3: Run React Doctor check**
- Run: `npx -y react-doctor@latest . --verbose --diff`

**Step 4: Final review**
- Confirm pages are route-separated and backend-ready.
