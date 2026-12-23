import { sql } from "./db";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
}

export function jsonOk(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const hops = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    // The hosting proxy appends the real client address after any visitor-supplied hops.
    return hops[hops.length - 1] || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function rateLimit(key: string, max = MAX_ATTEMPTS): Promise<boolean> {
  const resetAt = new Date(Date.now() + WINDOW_MS).toISOString();
  await sql("delete from rate_limits where reset_at < now()");
  const rows = await sql<{ count: number | string }>(
    `insert into rate_limits (key, count, reset_at)
     values ($1, 1, $2)
     on conflict (key) do update
       set count = case
             when rate_limits.reset_at < now() then 1
             else rate_limits.count + 1
           end,
           reset_at = case
             when rate_limits.reset_at < now() then excluded.reset_at
             else rate_limits.reset_at
           end
     returning count`,
    [key, resetAt],
  );
  return Number(rows[0]?.count ?? max + 1) <= max;
}

export function assertMutationOrigin(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site) return jsonError("Forbidden", 403);
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return jsonError("Forbidden", 403);
  return null;
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = (await request.json()) as unknown;
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
