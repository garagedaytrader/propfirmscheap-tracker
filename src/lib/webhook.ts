const DEFAULT_SIGNUP_WEBHOOK_URL =
  "https://api2.cursor.sh/automations/webhook/d57f0c47-afeb-50ed-9292-198c1d1c725e";
const WEBHOOK_TIMEOUT_MS = 8000;

export type MemberSignupPayload = {
  event: "member_signup";
  createdAt: string;
  totalMembers: number;
};

export type WebhookPingPayload = {
  event: "ping_check";
};

export type WebhookDelivery = {
  hasSecret: boolean;
  secretLength: number;
  webhookUrl: string;
  httpStatus: number | null;
  ok: boolean;
  error: string | null;
};

function readEnv(name: string): string {
  // Bracket access keeps Next.js from inlining a build-time empty value.
  return process.env[name] ?? "";
}

export function signupWebhookUrl(): string {
  return readEnv("SIGNUP_WEBHOOK_URL").trim() || DEFAULT_SIGNUP_WEBHOOK_URL;
}

export function signupWebhookToken(): string {
  let raw = readEnv("SIGNUP_WEBHOOK_SECRET").trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  raw = raw.replace(/^Bearer\s+/i, "");
  return raw.replace(/\s+/g, "");
}

export async function deliverSignupWebhook(
  payload: MemberSignupPayload | WebhookPingPayload,
): Promise<WebhookDelivery> {
  const secret = signupWebhookToken();
  const webhookUrl = signupWebhookUrl();
  const result: WebhookDelivery = {
    hasSecret: secret !== "",
    secretLength: secret.length,
    webhookUrl,
    httpStatus: null,
    ok: false,
    error: null,
  };
  if (!secret) {
    result.error = "SIGNUP_WEBHOOK_SECRET is not set";
    return result;
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${secret}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    result.httpStatus = response.status;
    result.ok = response.ok;
    if (!response.ok) {
      result.error = `Webhook returned HTTP ${response.status}`;
      console.warn(`signup webhook failed with HTTP ${response.status}`);
    } else {
      console.warn(`signup webhook delivered with HTTP ${response.status}`);
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    result.error = name === "TimeoutError" || name === "AbortError" ? "Webhook timed out" : "Webhook request failed";
    console.warn(`signup webhook ${result.error}`);
  }
  return result;
}

export async function notifyMemberSignup(payload: MemberSignupPayload): Promise<void> {
  await deliverSignupWebhook(payload);
}
