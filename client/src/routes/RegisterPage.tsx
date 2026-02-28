import { motion, useReducedMotion } from "motion/react";
import {
  Form,
  Link,
  redirect,
  useActionData,
  useNavigation,
  type ActionFunctionArgs,
} from "react-router";
import { useState } from "react";
import { AuthCard } from "../components/auth/AuthCard";
import { AuthInput } from "../components/auth/AuthInput";
import { normalizeAuthApiError, registerAccount } from "../lib/auth/api";
import {
  sanitizeRegisterInput,
  validateRegisterInput,
} from "../lib/auth/validation";
import type { FieldErrors, RegisterField, RegisterInput } from "../lib/auth/types";

type RegisterActionData = {
  fieldErrors?: FieldErrors<RegisterField>;
  formError?: string;
  values?: {
    firstName: string;
    lastName: string;
    email: string;
    acceptTerms: boolean;
  };
};

function passwordStrength(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export async function registerAction({
  request,
}: ActionFunctionArgs): Promise<RegisterActionData | Response> {
  const formData = await request.formData();
  const raw: RegisterInput = {
    firstName: String(formData.get("firstName") ?? ""),
    lastName: String(formData.get("lastName") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
    acceptTerms: formData.get("acceptTerms") === "on",
  };

  const sanitized = sanitizeRegisterInput(raw);
  const fieldErrors = validateRegisterInput(sanitized);
  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      values: {
        firstName: sanitized.firstName,
        lastName: sanitized.lastName,
        email: sanitized.email,
        acceptTerms: sanitized.acceptTerms,
      },
    };
  }

  try {
    await registerAccount({
      firstName: sanitized.firstName,
      lastName: sanitized.lastName,
      email: sanitized.email,
      password: sanitized.password,
    });
    return redirect(
      `/auth/verify?flow=register&email=${encodeURIComponent(sanitized.email)}`,
    );
  } catch (error) {
    return {
      formError: normalizeAuthApiError(error),
      values: {
        firstName: sanitized.firstName,
        lastName: sanitized.lastName,
        email: sanitized.email,
        acceptTerms: sanitized.acceptTerms,
      },
    };
  }
}

export function RegisterPage() {
  const actionData = useActionData<RegisterActionData>();
  const navigation = useNavigation();
  const isSubmitting = navigation.state === "submitting";
  const [password, setPassword] = useState("");
  const reduceMotion = useReducedMotion();

  const strength = passwordStrength(password);

  return (
    <AuthCard title="Create account">
      {actionData?.formError ? (
        <p className="mb-4 text-[13px] text-[#a4262c]">
          {actionData.formError}
        </p>
      ) : null}

      <Form method="post" className="mx-auto w-full space-y-5 text-left">
        <div className="grid gap-4 sm:grid-cols-2">
          <AuthInput
            name="firstName"
            placeholder="First name"
            tooltip="Enter your first name"
            autoComplete="given-name"
            defaultValue={actionData?.values?.firstName}
            error={actionData?.fieldErrors?.firstName}
            required
          />
          <AuthInput
            name="lastName"
            placeholder="Last name"
            tooltip="Enter your last name"
            autoComplete="family-name"
            defaultValue={actionData?.values?.lastName}
            error={actionData?.fieldErrors?.lastName}
            required
          />
        </div>

        <AuthInput
          name="email"
          type="email"
          placeholder="someone@example.com"
          tooltip="Choose an email address"
          autoComplete="email"
          defaultValue={actionData?.values?.email}
          error={actionData?.fieldErrors?.email}
          required
        />
        <AuthInput
          name="password"
          type="password"
          placeholder="Create password"
          tooltip="Must be at least 8 characters with letters and numbers"
          showPasswordToggle
          autoComplete="new-password"
          error={actionData?.fieldErrors?.password}
          onChange={(event) => setPassword(event.currentTarget.value)}
          required
        />
        <AuthInput
          name="confirmPassword"
          type="password"
          placeholder="Confirm password"
          tooltip="Re-enter your password"
          showPasswordToggle
          autoComplete="new-password"
          error={actionData?.fieldErrors?.confirmPassword}
          required
        />

        {password ? (
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.2 }}
            className="space-y-1.5"
          >
            <div className="grid grid-cols-4 gap-1.5">
              {[0, 1, 2, 3].map((step) => (
                <span
                  key={step}
                  className={`h-1.5 rounded-full ${
                    step < strength
                      ? strength <= 1
                        ? "bg-red-500"
                        : strength === 2
                          ? "bg-orange-500"
                          : strength === 3
                            ? "bg-yellow-500"
                            : "bg-green-500"
                      : "bg-gray-200"
                  }`}
                />
              ))}
            </div>
            <p className="text-center text-[11px] font-medium text-[#605e5c]">
              {strength === 1 ? <span className="text-red-500">Weak password</span> : null}
              {strength === 2 ? <span className="text-orange-500">Fair password</span> : null}
              {strength === 3 ? <span className="text-yellow-500">Good password</span> : null}
              {strength === 4 ? <span className="text-green-500">Strong password</span> : null}
            </p>
          </motion.div>
        ) : null}

        <label className="flex items-start gap-2 text-[13px] text-[#242424]">
          <input
            name="acceptTerms"
            type="checkbox"
            defaultChecked={actionData?.values?.acceptTerms}
            className="mt-0.5 h-4 w-4"
          />
          <span>I agree to the terms and privacy policy.</span>
        </label>
        {actionData?.fieldErrors?.acceptTerms ? (
          <p className="text-[12px] text-[#a4262c]">{actionData.fieldErrors.acceptTerms}</p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-3 inline-flex w-full items-center justify-center bg-[#0078D4] px-8 py-2 font-medium text-white transition-colors hover:bg-[#005a9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Creating account..." : "Next"}
        </button>
      </Form>

      <p className="mt-5 text-[13px]">
        Already registered?{" "}
        <Link className="text-[#0078D4] hover:underline" to="/auth/login">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
