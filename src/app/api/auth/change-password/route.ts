import {
  clearUserSessions,
  createSession,
  findUserByEmail,
  getRequestUser,
  hashPassword,
  publicUser,
  serializeSessionCookie,
  sessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/http";
import { parsePassword } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;

  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  if (!(await rateLimit(`change-password:${user.id}:${clientIp(request)}`))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const currentPassword = parsePassword(body.currentPassword);
  const newPassword = parsePassword(body.newPassword);
  if (!currentPassword) return jsonError("Current password is incorrect.", 401);
  if (!newPassword) return jsonError("New password must be 8 to 128 characters.", 400);

  const row = await findUserByEmail(user.email);
  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    return jsonError("Current password is incorrect.", 401);
  }

  await sql("update users set password_hash = $1 where id = $2", [await hashPassword(newPassword), user.id]);
  await clearUserSessions(user.id);
  const token = await createSession(user.id);
  const response = jsonOk({ user: publicUser(user) });
  response.headers.append("set-cookie", serializeSessionCookie(sessionCookie(token, request)));
  return response;
}
