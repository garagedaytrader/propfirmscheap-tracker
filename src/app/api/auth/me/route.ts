import { getRequestUser, publicUser } from "@/lib/auth";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  return jsonOk({ user: user ? publicUser(user) : null });
}
