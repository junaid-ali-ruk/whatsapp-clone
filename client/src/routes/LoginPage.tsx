import {
  Form,
  Link,
  redirect,
  useActionData,
  useNavigation,
  useSearchParams,
  type ActionFunctionArgs,
} from "react-router";
import { AuthCard } from "../components/auth/AuthCard";
import { AuthInput } from "../components/auth/AuthInput";
import {
  AuthApiRequestError,
  loginAccount,
  normalizeAuthApiError,
} from "../lib/auth/api";
import { sanitizeEmail, validateLoginInput } from "../lib/auth/validation";
import type { FieldErrors, LoginField } from "../lib/auth/types";

type LoginActionData = {
  fieldErrors?: FieldErrors<LoginField>;
  formError?: string;
  values?: {
    email: string;
  };
};

export async function loginAction({
  request,
}: ActionFunctionArgs): Promise<LoginActionData | Response> {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const sanitized = {
    email: sanitizeEmail(email),
    password,
  };

  const fieldErrors = validateLoginInput(sanitized);
  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      values: { email: sanitized.email },
    };
  }

  try {
    await loginAccount(sanitized);
    return redirect("/");
  } catch (error) {
    if (error instanceof AuthApiRequestError && error.status === 403) {
      return redirect(
        `/auth/verify?flow=register&email=${encodeURIComponent(sanitized.email)}`,
      );
    }

    return {
      formError: normalizeAuthApiError(error),
      values: { email: sanitized.email },
    };
  }
}

export function LoginPage() {
  const actionData = useActionData<LoginActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const isSubmitting = navigation.state === "submitting";
  const fromRegistration = searchParams.get("registered") === "1";
  const fromVerify = searchParams.get("verified") === "1";
  const fromReset = searchParams.get("reset") === "1";

  return (
    <AuthCard title="Sign in">
      {fromRegistration ? (
        <p className="mb-4 text-[13px] text-[#107c10]">
          Registration successful. You can sign in now.
        </p>
      ) : null}
      {fromVerify ? (
        <p className="mb-4 text-[13px] text-[#107c10]">
          Email verified. Sign in with your password.
        </p>
      ) : null}
      {fromReset ? (
        <p className="mb-4 text-[13px] text-[#107c10]">
          Password updated. Sign in with your new password.
        </p>
      ) : null}
      {actionData?.formError ? (
        <p className="mb-4 text-[13px] text-[#a4262c]">
          {actionData.formError}
        </p>
      ) : null}

      <Form method="post" className="mx-auto w-full space-y-5 text-left">
        <AuthInput
          name="email"
          type="email"
          placeholder="Email"
          tooltip="Enter your email address"
          autoComplete="email"
          defaultValue={actionData?.values?.email}
          error={actionData?.fieldErrors?.email}
          required
        />
        <AuthInput
          name="password"
          type="password"
          placeholder="Password"
          tooltip="Enter your account password"
          showPasswordToggle
          autoComplete="current-password"
          error={actionData?.fieldErrors?.password}
          required
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-3 inline-flex w-full items-center justify-center bg-[#0078D4] px-8 py-2 font-medium text-white transition-colors hover:bg-[#005a9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Signing in..." : "Next"}
        </button>
      </Form>

      <div className="mt-5 space-y-2 text-[13px]">
        <p>
          No account?{" "}
          <Link className="text-[#0078D4] hover:underline" to="/auth/register">
            Create one!
          </Link>
        </p>
        <p>
          <Link className="text-[#0078D4] hover:underline" to="/auth/forgot-password">
            Forgot password?
          </Link>
        </p>
      </div>
    </AuthCard>
  );
}
