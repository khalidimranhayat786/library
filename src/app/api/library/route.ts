import { HttpError, requireUser } from "@/lib/auth";
import { performAction } from "@/lib/library-actions";
import { getSnapshot } from "@/lib/snapshot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function respondError(error: unknown) {
  const err = error as Error & { code?: string; cause?: { code?: string } };
  if (err.code === "23505" || err.cause?.code === "23505") return Response.json({ error: "This ID, username or email is already in use." }, { status: 409 });
  if (err.code === "23503" || err.cause?.code === "23503") return Response.json({ error: "This record is used elsewhere and cannot be removed." }, { status: 409 });
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Library request failed:", error);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
export async function GET(request: Request) {
  try { return Response.json(await getSnapshot(request)); }
  catch (error) { return respondError(error); }
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await request.json() as Record<string, unknown>;
    const action = String(body.action ?? "");
    return Response.json({ ok: true, ...await performAction(user, action, body) });
  } catch (error) { return respondError(error); }
}
