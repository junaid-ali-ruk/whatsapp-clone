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
  normalizeAuthApiError,
  requestPasswordReset,
} from "../lib/auth/api";
import {
  sanitizeEmail,
  validateForgotPasswordInput,
} from "../lib/auth/validation";
import type { FieldErrors, ForgotPasswordField } from "../lib/auth/types";

type ForgotPasswordActionData = {
  fieldErrors?: FieldErrors<ForgotPasswordField>;
  formError?: string;
  values?: {
    email: string;
  };
};

export async function forgotPasswordAction({
  request,
}: ActionFunctionArgs): Promise<ForgotPasswordActionData | Response> {
  const formData = await request.formData();
  const email = sanitizeEmail(String(formData.get("email") ?? ""));

  const fieldErrors = validateForgotPasswordInput({ email });
  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      values: { email },
    };
  }

  try {
    await requestPasswordReset({ email });
    return redirect(
      `/auth/verify?flow=reset&email=${encodeURIComponent(email)}`,
    );
  } catch (error) {
    return {
      formError: normalizeAuthApiError(error),
      values: { email },
    };
  }
}

export function ForgotPasswordPage() {
  const actionData = useActionData<ForgotPasswordActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const isSubmitting = navigation.state === "submitting";
  const emailFromQuery = searchParams.get("email") ?? "";

  return (
    <AuthCard
      title="Recover account"
      subtitle="Enter your email and we'll send a secure OTP for password reset."
    >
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
          tooltip="Enter the email you used to sign up"
          autoComplete="email"
          defaultValue={actionData?.values?.email ?? emailFromQuery}
          error={actionData?.fieldErrors?.email}
          required
        />
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-3 inline-flex w-full items-center justify-center bg-[#0078D4] px-8 py-2 font-medium text-white transition-colors hover:bg-[#005a9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Sending code..." : "Send code"}
        </button>
      </Form>

      <p className="mt-5 text-[13px]">
        Remember your password?{" "}
        <Link className="text-[#0078D4] hover:underline" to="/auth/login">
          sign in
        </Link>
      </p>
    </AuthCard>
  );
}
