import {
  clearUserSessions,
  findUserByEmail,
  hashPassword,
  ownerExportCodeConfigured,
  ownerExportCodeMatches,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/http";
import { parseEmail, parsePassword } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`owner-reset:${clientIp(request)}`, 5))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }
  if (!ownerExportCodeConfigured()) {
    return jsonError("Owner reset is not configured.", 503);
  }

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const ownerCode = typeof body.ownerCode === "string" ? body.ownerCode : null;
  if (!ownerExportCodeMatches(ownerCode)) return jsonError("Forbidden", 403);

  const email = parseEmail(body.email);
  const newPassword = parsePassword(body.newPassword);
  if (!email) return jsonError("Enter a valid email address.", 400);
  if (!newPassword) return jsonError("New password must be 8 to 128 characters.", 400);

  const user = await findUserByEmail(email);
  if (!user) return jsonError("No account found for that email.", 404);

  await sql("update users set password_hash = $1 where id = $2", [await hashPassword(newPassword), user.id]);
  await clearUserSessions(user.id);
  return jsonOk({ ok: true });
}
