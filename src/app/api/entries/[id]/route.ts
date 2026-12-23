import { getRequestUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseEntryBody, upsertFirm } from "@/lib/entries";
import { assertMutationOrigin, jsonError, jsonOk, readJson } from "@/lib/http";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const { id } = await context.params;
  const existing = await sql<{ id: string }>(
    "select id from entries where id = $1 and user_id = $2 limit 1",
    [id, user.id],
  );
  if (!existing[0]) return jsonError("Entry not found.", 404);

  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const parsed = parseEntryBody(body);
  if ("error" in parsed) return jsonError(parsed.error, 400);

  const firm = await upsertFirm(user.id, parsed.firmName);
  await sql(
    `update entries
     set firm_id = $1, kind = $2, category = $3, amount_cents = $4, occurred_on = $5,
         note = $6, is_lump_sum = $7, updated_at = now()
     where id = $8 and user_id = $9`,
    [
      firm.id,
      parsed.kind,
      parsed.category,
      parsed.amountCents,
      parsed.occurredOn,
      parsed.note,
      parsed.isLumpSum,
      id,
      user.id,
    ],
  );
  return jsonOk({
    entry: {
      id,
      firmId: firm.id,
      firmName: firm.name,
      kind: parsed.kind,
      category: parsed.category,
      amountCents: parsed.amountCents,
      occurredOn: parsed.occurredOn,
      note: parsed.note,
      isLumpSum: parsed.isLumpSum,
    },
  });
}

export async function DELETE(request: Request, context: RouteContext) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const { id } = await context.params;
  const deleted = await sql<{ id: string }>(
    "delete from entries where id = $1 and user_id = $2 returning id",
    [id, user.id],
  );
  if (!deleted[0]) return jsonError("Entry not found.", 404);
  return jsonOk({ ok: true });
}
