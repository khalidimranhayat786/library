import { changeMyPassword, getUser, HttpError, loginAccount, logoutAccount, publicUser, registerAccount, requireUser, updateMyProfile } from "@/lib/auth";
import { db } from "@/db";
import { librarians } from "@/db/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const noStore = { "Cache-Control": "no-store" };

/** Called without a bearer token to check whether the browser retained its cookie. */
export async function GET(request: Request) {
  try {
    const user = await getUser(request);
    if (!user) {
      const existing = await db.select({ id: librarians.id }).from(librarians).limit(1);
      return Response.json({ error: "No active cookie session.", setupRequired: !existing.length }, { status: 401, headers: noStore });
    }
    return Response.json({ ok: true, user: publicUser(user) }, { headers: noStore });
  } catch (error) {
    console.error("Session check failed:", error);
    return Response.json({ error: "Unable to check your session." }, { status: 500, headers: noStore });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? "");
    if (action === "register") {
      const result = await registerAccount(request, body);
      return Response.json({ ok: true, user: result.user, sessionToken: result.sessionToken, pending: result.pending,
        message: result.pending ? "Account requested. An administrator must approve it before you can sign in." : "Administrator account created." },
      { status: 201, headers: { ...noStore, ...(result.cookie ? { "Set-Cookie": result.cookie } : {}) } });
    }
    if (action === "login") {
      const result = await loginAccount(request, body);
      return Response.json({ ok: true, user: result.user, sessionToken: result.sessionToken },
        { headers: { ...noStore, "Set-Cookie": result.cookie } });
    }
    if (action === "logout") {
      const cookie = await logoutAccount(request);
      return Response.json({ ok: true }, { headers: { ...noStore, "Set-Cookie": cookie } });
    }
    const user = await requireUser(request);
    if (action === "profile") return Response.json({ ok: true, user: await updateMyProfile(user, body) }, { headers: noStore });
    if (action === "password") {
      await changeMyPassword(user, body);
      return Response.json({ ok: true, message: "Password updated successfully." }, { headers: noStore });
    }
    throw new HttpError(400, "Unknown account action.");
  } catch (error) {
    const err = error as Error & { code?: string; cause?: { code?: string } };
    if (err.code === "23505" || err.cause?.code === "23505") return Response.json({ error: "That username or email is already registered." }, { status: 409, headers: noStore });
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers: noStore });
    console.error("Auth error:", error);
    return Response.json({ error: "Unable to complete this request. Please try again." }, { status: 500, headers: noStore });
  }
}
