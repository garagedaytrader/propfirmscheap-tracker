import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { sql } from "./db";

const scrypt = promisify(scryptCb);

export const SESSION_COOKIE = "pfc_session";
const SESSION_DAYS = 30;
const MAX_SESSIONS_PER_USER = 20;

export type AuthUser = {
  id: string;
  email: string;
  displayName: string | null;
};

export type PublicUser = AuthUser & {
  isOwner: boolean;
};

type UserRow = {
  id: string;
  email: string;
  display_name: string | null;
  password_hash: string;
};

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltHex, hashHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newId(): string {
  return crypto.randomUUID();
}

export function sessionExpiry(): Date {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
}

export function cookieSecure(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(token: string, request: Request, maxAge = SESSION_DAYS * 24 * 60 * 60) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: cookieSecure(request),
    path: "/",
    maxAge,
  };
}

export async function createSession(userId: string): Promise<string> {
  await sql("delete from sessions where expires_at < now()");
  const existing = await sql<{ id: string }>(
    "select id from sessions where user_id = $1 order by created_at desc",
    [userId],
  );
  if (existing.length >= MAX_SESSIONS_PER_USER) {
    const stale = existing.slice(MAX_SESSIONS_PER_USER - 1);
    for (const row of stale) {
      await sql("delete from sessions where id = $1", [row.id]);
    }
  }
  const token = randomBytes(32).toString("hex");
  await sql(
    "insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, $4)",
    [newId(), userId, hashToken(token), sessionExpiry().toISOString()],
  );
  return token;
}

export async function destroySession(token: string | undefined): Promise<void> {
  if (!token) return;
  await sql("delete from sessions where token_hash = $1", [hashToken(token)]);
}

export async function clearUserSessions(userId: string): Promise<void> {
  await sql("delete from sessions where user_id = $1", [userId]);
}

export function serializeSessionCookie(cookie: ReturnType<typeof sessionCookie>): string {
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

export async function userFromToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token) return null;
  const rows = await sql<UserRow>(
    `select u.id, u.email, u.display_name, u.password_hash
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now()
     limit 1`,
    [hashToken(token)],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, email: row.email, displayName: row.display_name };
}

export async function getRequestUser(request: Request): Promise<AuthUser | null> {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)pfc_session=([^;]+)/);
  const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
  return userFromToken(token);
}

export async function getCookieUser(): Promise<AuthUser | null> {
  const store = await cookies();
  return userFromToken(store.get(SESSION_COOKIE)?.value);
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const rows = await sql<UserRow>(
    "select id, email, display_name, password_hash from users where lower(email) = lower($1) limit 1",
    [email],
  );
  return rows[0] ?? null;
}

export function ownerEmail(): string {
  return (process.env.OWNER_EMAIL || "garagedaytrader@gmail.com").trim().toLowerCase();
}

export function isOwnerEmail(email: string): boolean {
  return email.trim().toLowerCase() === ownerEmail();
}

export function ownerExportCode(): string {
  return process.env.OWNER_EXPORT_CODE?.trim() ?? "";
}

export function ownerExportCodeConfigured(): boolean {
  return ownerExportCode() !== "";
}

export function ownerExportCodeMatches(provided: string | null): boolean {
  const expected = ownerExportCode();
  if (!expected || provided == null) return false;
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function publicUser(user: AuthUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    isOwner: isOwnerEmail(user.email),
  };
}
