import { getRequestUser, newId } from "@/lib/auth";
import { sql } from "@/lib/db";
import { SUGGESTED_FIRMS } from "@/lib/firms";
import { assertMutationOrigin, jsonError, jsonOk, readJson } from "@/lib/http";
import { parseFirmName } from "@/lib/validate";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const firms = await sql<{ id: string; name: string }>(
    "select id, name from firms where user_id = $1 order by lower(name) asc",
    [user.id],
  );
  return jsonOk({ suggested: SUGGESTED_FIRMS, firms });
}

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const name = parseFirmName(body.name);
  if (!name) return jsonError("Enter a firm name up to 80 characters.", 400);

  const existing = await sql<{ id: string; name: string }>(
    "select id, name from firms where user_id = $1 and lower(name) = lower($2) limit 1",
    [user.id, name],
  );
  if (existing[0]) return jsonOk({ firm: existing[0] });

  const count = await sql<{ n: string | number }>("select count(*) as n from firms where user_id = $1", [user.id]);
  if (Number(count[0]?.n ?? 0) >= 200) return jsonError("Firm limit reached.", 400);

  const firm = { id: newId(), name };
  await sql("insert into firms (id, user_id, name) values ($1, $2, $3)", [firm.id, user.id, firm.name]);
  return jsonOk({ firm }, 201);
}
