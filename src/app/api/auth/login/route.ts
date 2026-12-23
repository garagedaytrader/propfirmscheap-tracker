import { createSession, findUserByEmail, publicUser, sessionCookie, verifyPassword } from "@/lib/auth";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/http";
import { parseEmail, parsePassword } from "@/lib/validate";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`login:${clientIp(request)}`))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const email = parseEmail(body.email);
  const password = parsePassword(body.password);
  if (!email || !password) return jsonError("Email or password is incorrect.", 401);

  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return jsonError("Email or password is incorrect.", 401);
  }

  const token = await createSession(user.id);
  const response = jsonOk({
    user: publicUser({ id: user.id, email: user.email, displayName: user.display_name }),
  });
  const cookie = sessionCookie(token, request);
  const parts = [
    `${cookie.name}=${encodeURIComponent(cookie.value)}`,
    `Path=${cookie.path}`,
    `Max-Age=${cookie.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (cookie.secure) parts.push("Secure");
  response.headers.append("set-cookie", parts.join("; "));
  return response;
}
