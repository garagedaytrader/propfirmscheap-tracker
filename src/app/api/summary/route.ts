import { getRequestUser, publicUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { loadTracker, parseRange } from "@/lib/summary";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const range = parseRange(new URL(request.url).searchParams);
  if ("error" in range) return jsonError(range.error, 400);
  const tracker = await loadTracker(user.id, range);
  return jsonOk({ user: publicUser(user), ...tracker });
}
