import { useEffect, useState } from "react";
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
import { OtpInput } from "../components/auth/OtpInput";
import {
  normalizeAuthApiError,
  requestPasswordReset,
  resendRegistrationCode,
  verifyAccountCode,
  verifyPasswordResetCode,
} from "../lib/auth/api";
import { sanitizeEmail, validateVerifyInput } from "../lib/auth/validation";
import type { FieldErrors, VerifyField, VerifyFlow } from "../lib/auth/types";

type VerifyActionData = {
  fieldErrors?: FieldErrors<VerifyField>;
  formError?: string;
  values?: {
    email: string;
    flow: VerifyFlow;
  };
};

export async function verifyCodeAction({
  request,
}: ActionFunctionArgs): Promise<VerifyActionData | Response> {
  const formData = await request.formData();
  const email = sanitizeEmail(String(formData.get("email") ?? ""));
  const code = String(formData.get("code") ?? "").replace(/\D/g, "").slice(0, 6);
  const url = new URL(request.url);
  const flowValue = String(
    formData.get("flow") ?? url.searchParams.get("flow") ?? "reset",
  );
  const flow: VerifyFlow = flowValue === "register" ? "register" : "reset";

  const fieldErrors = validateVerifyInput({ email, code });
  if (Object.keys(fieldErrors).length > 0) {
    return {
      fieldErrors,
      values: { email, flow },
    };
  }

  try {
    if (flow === "register") {
      await verifyAccountCode({ email, code });
      return redirect("/auth/login?registered=1&verified=1");
    }

    await verifyPasswordResetCode({ email, code });
    return redirect("/auth/reset-password");
  } catch (error) {
    return {
      formError: normalizeAuthApiError(error),
      values: { email, flow },
    };
  }
}

export function VerifyCodePage() {
  const actionData = useActionData<VerifyActionData>();
  const navigation = useNavigation();
  const [searchParams] = useSearchParams();
  const isSubmitting = navigation.state === "submitting";

  const queryEmail = searchParams.get("email") ?? "";
  const flow: VerifyFlow =
    actionData?.values?.flow ?? (searchParams.get("flow") === "register" ? "register" : "reset");
  const isRegistrationFlow = flow === "register";
  const initialEmail = actionData?.values?.email ?? queryEmail;

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    setEmail(initialEmail);
  }, [initialEmail]);

  useEffect(() => {
    if (resendTimer <= 0) {
      return undefined;
    }
    const interval = window.setInterval(() => {
      setResendTimer((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [resendTimer]);

  const canResend = resendTimer === 0 && !isResending;

  return (
    <AuthCard
      title={isRegistrationFlow ? "Verify email" : "Enter reset code"}
      subtitle={
        isRegistrationFlow
          ? `We sent an OTP to ${email || "your email"}. Enter it to activate your account.`
          : `We sent a reset OTP to ${email || "your email"}. Enter it to continue.`
      }
    >
      {actionData?.formError ? (
        <p className="mb-4 text-[13px] text-[#a4262c]">
          {actionData.formError}
        </p>
      ) : null}
      {resendError ? (
        <p className="mb-4 text-[13px] text-[#a4262c]">
          {resendError}
        </p>
      ) : null}
      {resendMessage ? (
        <p className="mb-4 text-[13px] text-[#107c10]">
          {resendMessage}
        </p>
      ) : null}

      <Form method="post" className="mx-auto w-full space-y-6 text-left">
        <input type="hidden" name="flow" value={flow} />
        <AuthInput
          name="email"
          type="email"
          placeholder="Email"
          tooltip="Enter the email you used to sign up"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.currentTarget.value)}
          error={actionData?.fieldErrors?.email}
          required
        />
        <OtpInput
          value={code}
          onChange={setCode}
          error={actionData?.fieldErrors?.code}
          disabled={isSubmitting}
        />
        <p className="text-center text-[12px] text-[#605e5c]">
          Paste full 6-digit OTP in any box (Ctrl+V).
        </p>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center bg-[#0078D4] px-8 py-2 font-medium text-white transition-colors hover:bg-[#005a9e] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Verifying..." : "Verify"}
        </button>
      </Form>

      <div className="mt-5 space-y-2 text-[13px]">
        <button
          type="button"
          disabled={!canResend}
          className="text-[#0078D4] hover:underline disabled:cursor-not-allowed disabled:text-[#605e5c] disabled:no-underline"
          onClick={async () => {
            const sanitizedEmail = sanitizeEmail(email);
            setResendError(null);
            setResendMessage(null);

            if (!sanitizedEmail) {
              setResendError("Enter your email before requesting a new code.");
              return;
            }

            try {
              setIsResending(true);
              if (isRegistrationFlow) {
                await resendRegistrationCode({ email: sanitizedEmail });
              } else {
                await requestPasswordReset({ email: sanitizedEmail });
              }
              setResendTimer(60);
              setResendMessage("A new code was sent.");
            } catch (error) {
              setResendError(normalizeAuthApiError(error));
            } finally {
              setIsResending(false);
            }
          }}
        >
          {isResending
            ? "Resending..."
            : resendTimer > 0
              ? `Resend code in ${resendTimer}s`
              : "Resend code"}
        </button>
        <div>
          <Link
            className="text-[#0078D4] hover:underline"
            to={isRegistrationFlow ? "/auth/register" : "/auth/forgot-password"}
          >
            {isRegistrationFlow ? "Back to registration" : "Use a different email"}
          </Link>
        </div>
      </div>
    </AuthCard>
  );
}
