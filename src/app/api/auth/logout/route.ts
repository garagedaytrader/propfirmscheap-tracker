import { destroySession, SESSION_COOKIE, sessionCookie } from "@/lib/auth";
import { assertMutationOrigin, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)pfc_session=([^;]+)/);
  const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
  await destroySession(token);
  const cleared = sessionCookie("", request, 0);
  const parts = [
    `${SESSION_COOKIE}=`,
    `Path=${cleared.path}`,
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (cleared.secure) parts.push("Secure");
  const response = jsonOk({ ok: true });
  response.headers.append("set-cookie", parts.join("; "));
  return response;
}
