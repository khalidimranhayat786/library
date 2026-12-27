import { db } from "@/db";
import { activities, librarians, sessions } from "@/db/schema";
import { and, eq, gt, or, sql } from "drizzle-orm";
import { compare, hash } from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import type { Librarian } from "@/lib/types";
import { ensureOfflineSchema } from "@/lib/offline-schema";
import { ensureInitialData } from "@/lib/demo";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function assert(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new HttpError(status, message);
}

// --- Local-only hardening for the offline editions --------------------------------------
// The offline server listens on 127.0.0.1 only. Rejecting any other Host header also blocks
// "DNS rebinding" (a website pointing its own name at 127.0.0.1 to talk to this server).
const trustedHosts = new Set(["127.0.0.1", "localhost", "[::1]"]);
function assertTrustedHost(request: Request) {
  if (!process.env.MCS_OFFLINE_DB_DIR) return;
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const name = host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : host.split(":")[0];
  assert(trustedHosts.has(name), "This offline library can only be opened from the computer it runs on (http://127.0.0.1).", 403);
}
// Slow down password guessing: 8 wrong passwords for one account lock sign-in for 10 minutes.
const failedLogins = new Map<string, { count: number; blockedUntil: number }>();
const maxLoginFailures = 8;
const loginBlockMs = 10 * 60 * 1000;
function assertLoginAllowed(identity: string) {
  const entry = failedLogins.get(identity);
  if (entry && entry.blockedUntil > Date.now()) throw new HttpError(429, "Too many failed sign-in attempts. Please wait 10 minutes and try again.");
}
function recordLoginFailure(identity: string) {
  if (failedLogins.size > 2000) failedLogins.clear();
  const entry = failedLogins.get(identity);
  const count = (entry && entry.blockedUntil <= Date.now() ? entry.count : 0) + 1;
  failedLogins.set(identity, { count: count >= maxLoginFailures ? 0 : count, blockedUntil: count >= maxLoginFailures ? Date.now() + loginBlockMs : 0 });
}

const cookieName = "mcs_library_session";
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const cookieToken = (request: Request) => request.headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) ?? "";
const bearerToken = (request: Request) => request.headers.get("authorization")?.match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1]?.toLowerCase() ?? "";
const validTokens = (request: Request) => [...new Set([bearerToken(request), cookieToken(request)].filter((token) => /^[a-f0-9]{64}$/.test(token)))];
const isHttps = (request: Request) => new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
const cookieOptions = (request: Request) => isHttps(request) ? "; Secure; SameSite=None; Partitioned" : "; SameSite=Lax";
export type UserRow = typeof librarians.$inferSelect;

export function publicUser(user: UserRow): Librarian {
  return { id: user.id, fullName: user.fullName, username: user.username, email: user.email,
    role: user.role, status: user.status, photo: user.photo,
    createdAt: user.createdAt.toISOString(), lastLoginAt: user.lastLoginAt?.toISOString() ?? null };
}
export function validatePhoto(value: unknown) {
  assert(value === null || value === "" || (typeof value === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length < 1_500_000), "Please upload a PNG, JPEG or WebP image under 1 MB.");
  return value ? String(value) : null;
}
export async function getUser(request: Request): Promise<UserRow | null> {
  assertTrustedHost(request);
  await ensureOfflineSchema();
  for (const token of validTokens(request)) {
    const [result] = await db.select({ user: librarians }).from(sessions)
      .innerJoin(librarians, eq(sessions.librarianId, librarians.id))
      .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, new Date()), eq(librarians.status, "active"))).limit(1);
    if (result) return result.user;
  }
  return null;
}
export async function requireUser(request: Request) {
  const user = await getUser(request);
  assert(user, "Please sign in to continue.", 401);
  return user;
}
export function requireAdmin(user: UserRow) {
  assert(user.role === "admin", "Administrator access is required for this action.", 403);
}
async function issueSession(request: Request, userId: number) {
  const token = randomBytes(32).toString("hex");
  await db.insert(sessions).values({ tokenHash: digest(token), librarianId: userId, expiresAt: new Date(Date.now() + 30 * 86400000) });
  return { token, cookie: `${cookieName}=${token}; Path=/; HttpOnly; Max-Age=2592000${cookieOptions(request)}` };
}
export async function registerAccount(request: Request, input: Record<string, unknown>) {
  assertTrustedHost(request);
  await ensureInitialData();
  const fullName = String(input.fullName ?? "").trim();
  const username = String(input.username ?? "").trim().toLowerCase();
  const email = String(input.email ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  assert(fullName.length >= 2 && fullName.length <= 180, "Enter your full name.");
  assert(/^[a-z0-9._-]{3,30}$/.test(username), "Username must be 3–30 characters (letters, numbers, . _ -).");
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 255, "Enter a valid email address.");
  assert(password.length >= 8 && password.length <= 128, "Password must be at least 8 characters.");
  assert(password === input.confirmPassword, "Passwords do not match.");
  const passwordHash = await hash(password, 12);
  const user = await db.transaction(async (tx) => {
    if (!process.env.MCS_OFFLINE_DB_DIR) await tx.execute(sql`select pg_advisory_xact_lock(47392419)`);
    const first = !(await tx.select({ id: librarians.id }).from(librarians).limit(1)).length;
    const [created] = await tx.insert(librarians).values({ fullName, username, email, passwordHash,
      role: first ? "admin" : "librarian", status: first ? "active" : "pending" }).returning();
    await tx.insert(activities).values({ type: "staff", message: first ? `${fullName} established the administrator account` : `${fullName} requested a librarian account`, entityType: "librarian", entityId: created.id, actorId: first ? created.id : null });
    return created;
  });
  const session = user.status === "active" ? await issueSession(request, user.id) : null;
  return { user: publicUser(user), cookie: session?.cookie ?? null, sessionToken: session?.token ?? null, pending: user.status === "pending" };
}
export async function loginAccount(request: Request, input: Record<string, unknown>) {
  assertTrustedHost(request);
  await ensureInitialData();
  const identity = String(input.identity ?? "").trim().toLowerCase();
  const password = String(input.password ?? "");
  assertLoginAllowed(identity);
  const [user] = await db.select().from(librarians).where(or(eq(librarians.username, identity), eq(librarians.email, identity))).limit(1);
  const passwordMatches = user ? await compare(password, user.passwordHash) : false;
  if (!user || !passwordMatches) { recordLoginFailure(identity); throw new HttpError(401, "Incorrect username or password."); }
  failedLogins.delete(identity);
  assert(user.status === "active", user.status === "pending" ? "Your account is awaiting administrator approval." : "Your account has been deactivated.", 403);
  await db.update(librarians).set({ lastLoginAt: new Date() }).where(eq(librarians.id, user.id));
  await db.insert(activities).values({ type: "staff", message: `${user.fullName} signed in`, actorId: user.id, entityType: "librarian", entityId: user.id });
  const session = await issueSession(request, user.id);
  return { user: publicUser({ ...user, lastLoginAt: new Date() }), cookie: session.cookie, sessionToken: session.token };
}
export async function logoutAccount(request: Request) {
  for (const token of validTokens(request)) await db.delete(sessions).where(eq(sessions.tokenHash, digest(token)));
  return `${cookieName}=; Path=/; HttpOnly; Max-Age=0${cookieOptions(request)}`;
}
export async function updateMyProfile(user: UserRow, input: Record<string, unknown>) {
  const fullName = String(input.fullName ?? "").trim();
  const email = String(input.email ?? "").trim().toLowerCase();
  assert(fullName.length >= 2 && fullName.length <= 180, "Enter your full name.");
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
  const photo = input.photo === undefined ? user.photo : validatePhoto(input.photo);
  const [updated] = await db.update(librarians).set({ fullName, email, photo }).where(eq(librarians.id, user.id)).returning();
  await db.insert(activities).values({ type: "staff", message: `${updated.fullName} updated their profile`, actorId: user.id, entityType: "librarian", entityId: user.id });
  return publicUser(updated);
}
export async function changeMyPassword(user: UserRow, input: Record<string, unknown>) {
  assert(await compare(String(input.currentPassword ?? ""), user.passwordHash), "Current password is incorrect.", 403);
  const nextPassword = String(input.newPassword ?? "");
  assert(nextPassword.length >= 8 && nextPassword.length <= 128, "New password must be at least 8 characters.");
  assert(nextPassword === input.confirmPassword, "Passwords do not match.");
  await db.update(librarians).set({ passwordHash: await hash(nextPassword, 12) }).where(eq(librarians.id, user.id));
  await db.insert(activities).values({ type: "staff", message: `${user.fullName} changed their password`, actorId: user.id, entityType: "librarian", entityId: user.id });
}
