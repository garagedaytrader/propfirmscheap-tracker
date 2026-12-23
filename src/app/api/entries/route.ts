import { getRequestUser } from "@/lib/auth";
import { createEntry, parseEntryBody } from "@/lib/entries";
import { assertMutationOrigin, jsonError, jsonOk, readJson } from "@/lib/http";
import { loadTracker, parseRange } from "@/lib/summary";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const range = parseRange(new URL(request.url).searchParams);
  if ("error" in range) return jsonError(range.error, 400);
  const tracker = await loadTracker(user.id, range);
  return jsonOk({ entries: tracker.entries });
}

export async function POST(request: Request) {
  const blocked = assertMutationOrigin(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in required.", 401);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid request.", 400);
  const parsed = parseEntryBody(body);
  if ("error" in parsed) return jsonError(parsed.error, 400);
  const created = await createEntry(user.id, parsed);
  if ("error" in created) return jsonError(created.error, created.status);
  return jsonOk(created, 201);
}
