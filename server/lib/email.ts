import { Resend } from "resend";

const resendApiKey = process.env.RESEND_API_KEY;
const resendFromEmail = "OpenMessage <no-reply@resend.dev>";

const resend = resendApiKey ? new Resend(resendApiKey) : null;

type SendVerificationEmailInput = {
  to: string;
  firstName: string;
  code: string;
  expiresInMinutes: number;
};

export type SendVerificationEmailResult = {
  delivered: boolean;
  reason?: string;
};

export async function sendVerificationEmail(
  input: SendVerificationEmailInput,
): Promise<SendVerificationEmailResult> {
  if (!resend) {
    return {
      delivered: false,
      reason: "RESEND_API_KEY is missing.",
    };
  }

  const result = await resend.emails.send({
    from: resendFromEmail,
    to: input.to,
    subject: "Your verification code",
    html: `
      <div style="font-family: Arial, sans-serif; color: #0f172a;">
        <h2 style="margin-bottom: 12px;">Verification code</h2>
        <p style="margin-bottom: 10px;">Hi ${input.firstName},</p>
        <p style="margin-bottom: 16px;">
          Use this code to verify your account recovery request:
        </p>
        <p style="font-size: 28px; letter-spacing: 6px; margin: 12px 0; font-weight: 700;">
          ${input.code}
        </p>
        <p style="margin-top: 16px;">
          This code expires in ${input.expiresInMinutes} minutes.
        </p>
      </div>
    `,
  });

  if (result.error) {
    return {
      delivered: false,
      reason: result.error.message ?? "Email provider returned an unknown error.",
    };
  }

  return { delivered: true };
}
