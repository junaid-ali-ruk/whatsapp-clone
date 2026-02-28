import {
  Form,
  Link,
  redirect,
  useActionData,
  useNavigation,
  type ActionFunctionArgs,
} from "react-router";
import { AuthCard } from "../components/auth/AuthCard";
import { AuthInput } from "../components/auth/AuthInput";
import { normalizeAuthApiError, resetPassword } from "../lib/auth/api";
import { validateResetPasswordInput } from "../lib/auth/validation";
import type { FieldErrors, ResetPasswordField, ResetPasswordInput } from "../lib/auth/types";

type ResetPasswordActionData = {
  fieldErrors?: FieldErrors<ResetPasswordField>;
  formError?: string;
};

export async function resetPasswordAction({
  request,
}: ActionFunctionArgs): Promise<ResetPasswordActionData | Response> {
  const formData = await request.formData();
  const input: ResetPasswordInput = {
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  };

  const fieldErrors = validateResetPasswordInput(input);
  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  try {
    await resetPassword({ password: input.password });
    return redirect("/auth/login?reset=1");
  } catch (error) {
    return { formError: normalizeAuthApiError(error) };
  }
}

export function ResetPasswordPage() {
  const actionData = useActionData<ResetPasswordActionData>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";

  return (
    <AuthCard
      title="Create new password"
      subtitle="Use a strong password. After saving, sign in with your new credentials."
    >
      {actionData?.formError ? (
        <p className="mb-4 text-[13px] text-[#a4262c]">{actionData.formError}</p>
      ) : null}

      <Form method="post" className="mx-auto w-full space-y-5 text-left">
        <AuthInput
          name="password"
          type="password"
          placeholder="New password"
          tooltip="Use at least 8 characters with uppercase, lowercase, number and symbol."
          showPasswordToggle
          autoComplete="new-password"
          error={actionData?.fieldErrors?.password}
          required
        />
        <AuthInput
          name="confirmPassword"
          type="password"
          placeholder="Confirm new password"
          tooltip="Re-enter your new password."
          showPasswordToggle
          autoComplete="new-password"
          error={actionData?.fieldErrors?.confirmPassword}
          required
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-3 inline-flex w-full items-center justify-center bg-[#0078D4] px-8 py-2 font-medium text-white transition-colors hover:bg-[#005a9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Updating password..." : "Save new password"}
        </button>
      </Form>

      <p className="mt-5 text-[13px]">
        Remembered it?{" "}
        <Link className="text-[#0078D4] hover:underline" to="/auth/login">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
