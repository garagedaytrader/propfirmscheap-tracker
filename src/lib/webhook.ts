const DEFAULT_SIGNUP_WEBHOOK_URL =
  "https://api2.cursor.sh/automations/webhook/d57f0c47-afeb-50ed-9292-198c1d1c725e";
const WEBHOOK_TIMEOUT_MS = 4000;

export type MemberSignupPayload = {
  event: "member_signup";
  email: string;
  displayName: string | null;
  createdAt: string;
  totalMembers: number;
};

function signupWebhookToken(): string {
  const raw = process.env.SIGNUP_WEBHOOK_SECRET?.trim() ?? "";
  return raw.replace(/^Bearer\s+/i, "").trim();
}

export async function notifyMemberSignup(payload: MemberSignupPayload): Promise<void> {
  const secret = signupWebhookToken();
  if (!secret) return;

  const url = process.env.SIGNUP_WEBHOOK_URL?.trim() || DEFAULT_SIGNUP_WEBHOOK_URL;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`signup webhook failed with HTTP ${response.status}`);
    }
  } catch {
    // Signup must succeed even if the webhook is unset, slow, or unreachable.
  }
}
