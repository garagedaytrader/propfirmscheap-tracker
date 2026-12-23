import {
  findUserByEmail,
  getRequestUser,
  serializeSessionCookie,
  sessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { withTransaction } from "@/lib/db";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/http";
import { parsePassword } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;

  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  if (!(await rateLimit(`delete-account:${user.id}:${clientIp(request)}`, 5))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const password = parsePassword(body.password);
  if (!password) return jsonError("Current password is incorrect.", 403);

  const row = await findUserByEmail(user.email);
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return jsonError("Current password is incorrect.", 403);
  }

  await withTransaction(async (query) => {
    await query("delete from entries where user_id = $1", [user.id]);
    await query("delete from firms where user_id = $1", [user.id]);
    await query("delete from sessions where user_id = $1", [user.id]);
    await query("delete from users where id = $1", [user.id]);
  });

  const response = jsonOk({ ok: true });
  response.headers.append("set-cookie", serializeSessionCookie(sessionCookie("", request, 0)));
  return response;
}
