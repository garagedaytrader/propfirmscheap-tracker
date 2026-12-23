import { createSession, findUserByEmail, hashPassword, newId, publicUser, sessionCookie } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertMutationOrigin, clientIp, jsonError, jsonOk, rateLimit, readJson } from "@/lib/http";
import { parseDisplayName, parseEmail, parsePassword } from "@/lib/validate";
import { notifyMemberSignup } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`register:${clientIp(request)}`))) {
    return jsonError("Too many attempts. Try again in a few minutes.", 429);
  }

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);

  const email = parseEmail(body.email);
  const password = parsePassword(body.password);
  const displayName = parseDisplayName(body.displayName);
  if (!email) return jsonError("Enter a valid email address.", 400);
  if (!password) return jsonError("Password must be 8 to 128 characters.", 400);
  if (displayName === undefined) return jsonError("Display name must be 60 characters or fewer.", 400);

  const existing = await findUserByEmail(email);
  if (existing) return jsonError("An account with that email already exists.", 409);

  const userId = newId();
  try {
    await sql(
      "insert into users (id, email, password_hash, display_name) values ($1, $2, $3, $4)",
      [userId, email, await hashPassword(password), displayName],
    );
  } catch {
    return jsonError("An account with that email already exists.", 409);
  }

  const createdRows = await sql<{ created_at: string | Date }>(
    "select created_at from users where id = $1 limit 1",
    [userId],
  );
  const countRows = await sql<{ n: string | number }>("select count(*) as n from users");
  const createdAt = createdRows[0]?.created_at;
  const createdAtIso =
    createdAt instanceof Date
      ? createdAt.toISOString()
      : createdAt
        ? new Date(createdAt).toISOString()
        : new Date().toISOString();
  await notifyMemberSignup({
    event: "member_signup",
    email,
    displayName,
    createdAt: createdAtIso,
    totalMembers: Number(countRows[0]?.n ?? 0),
  });

  const token = await createSession(userId);
  const response = jsonOk({
    user: publicUser({ id: userId, email, displayName }),
  });
  response.headers.append(
    "set-cookie",
    serializeCookie(sessionCookie(token, request)),
  );
  return response;
}

function serializeCookie(cookie: ReturnType<typeof sessionCookie>): string {
  const parts = [
    `${cookie.name}=${encodeURIComponent(cookie.value)}`,
    `Path=${cookie.path}`,
    `Max-Age=${cookie.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (cookie.secure) parts.push("Secure");
  return parts.join("; ");
}
