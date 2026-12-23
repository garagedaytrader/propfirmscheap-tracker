import {
  getRequestUser,
  isOwnerEmail,
  ownerExportCodeConfigured,
  ownerExportCodeMatches,
} from "@/lib/auth";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit } from "@/lib/http";
import { deliverSignupWebhook } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;

  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  if (!isOwnerEmail(user.email)) return jsonError("Forbidden", 403);
  if (!ownerExportCodeConfigured()) {
    return jsonError("Owner check is not configured.", 503);
  }
  if (!(await rateLimit(`webhook-test:${user.id}:${clientIp(request)}`, 5))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }
  if (!ownerExportCodeMatches(request.headers.get("x-owner-code"))) {
    return jsonError("Forbidden", 403);
  }

  const delivery = await deliverSignupWebhook({ event: "ping_check" });
  return jsonOk(delivery, delivery.ok ? 200 : 502);
}
