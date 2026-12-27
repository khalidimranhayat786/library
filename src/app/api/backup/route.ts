import { db } from "@/db";
import { activities, books, cadets, categories, finePayments, librarians, loans, reservations, sessions, settings } from "@/db/schema";
import { sql } from "drizzle-orm";
import { assert, HttpError, requireAdmin, requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const keys = ["categories", "librarians", "settings", "books", "cadets", "loans", "reservations", "finePayments", "activities"] as const;
type BackupData = Record<(typeof keys)[number], Record<string, unknown>[]>;
const asDate = (value: unknown) => new Date(String(value));
const asOptionalDate = (value: unknown) => value ? asDate(value) : null;

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    requireAdmin(user);
    const [categoryRows, librarianRows, settingRows, bookRows, cadetRows, loanRows, reservationRows, paymentRows, activityRows] = await Promise.all([
      db.select().from(categories), db.select().from(librarians), db.select().from(settings), db.select().from(books),
      db.select().from(cadets), db.select().from(loans), db.select().from(reservations), db.select().from(finePayments), db.select().from(activities),
    ]);
    const backup = { format: "mcs-library-backup", version: 1, exportedAt: new Date().toISOString(),
      institution: "Military College Sui", data: {
        categories: categoryRows, librarians: librarianRows, settings: settingRows, books: bookRows,
        cadets: cadetRows, loans: loanRows, reservations: reservationRows, finePayments: paymentRows, activities: activityRows,
      } };
    return new Response(JSON.stringify(backup, null, 2), { headers: {
      "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="mcs-library-backup-${todayISO()}.json"`,
      "Cache-Control": "no-store",
    } });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error("Backup failed:", error);
    return Response.json({ error: error instanceof HttpError ? error.message : "Backup failed." }, { status });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    requireAdmin(user);
    const body = await request.json() as { backup?: { format?: unknown; version?: unknown; data?: unknown } };
    const backup = body.backup;
    assert(backup?.format === "mcs-library-backup" && backup.version === 1 && backup.data && typeof backup.data === "object", "Invalid backup file or unsupported version.");
    const data = backup.data as BackupData;
    assert(keys.every((key) => Array.isArray(data[key]) && data[key].length <= 100000), "Backup is missing a required section or is too large.");
    assert(data.librarians.some((row) => row.role === "admin" && row.status === "active"), "Backup must contain an active administrator account.");
    assert(data.settings.length === 1, "Backup must contain library settings.");
    await db.transaction(async (tx) => {
      await tx.delete(sessions);
      await tx.delete(activities);
      await tx.delete(finePayments);
      await tx.delete(reservations);
      await tx.delete(loans);
      await tx.delete(books);
      await tx.delete(cadets);
      await tx.delete(categories);
      await tx.delete(librarians);
      await tx.delete(settings);
      if (data.categories.length) await tx.insert(categories).values(data.categories.map((r) => ({ ...r, createdAt: asDate(r.createdAt) })) as (typeof categories.$inferInsert)[]);
      if (data.librarians.length) await tx.insert(librarians).values(data.librarians.map((r) => ({ ...r, createdAt: asDate(r.createdAt), lastLoginAt: asOptionalDate(r.lastLoginAt) })) as (typeof librarians.$inferInsert)[]);
      await tx.insert(settings).values(data.settings.map((r) => ({ ...r, updatedAt: asDate(r.updatedAt) })) as (typeof settings.$inferInsert)[]);
      if (data.books.length) await tx.insert(books).values(data.books.map((r) => ({ ...r, createdAt: asDate(r.createdAt), updatedAt: asDate(r.updatedAt) })) as (typeof books.$inferInsert)[]);
      if (data.cadets.length) await tx.insert(cadets).values(data.cadets.map((r) => ({ ...r, createdAt: asDate(r.createdAt), updatedAt: asDate(r.updatedAt) })) as (typeof cadets.$inferInsert)[]);
      if (data.loans.length) await tx.insert(loans).values(data.loans.map((r) => ({ ...r, createdAt: asDate(r.createdAt) })) as (typeof loans.$inferInsert)[]);
      if (data.reservations.length) await tx.insert(reservations).values(data.reservations.map((r) => ({ ...r, createdAt: asDate(r.createdAt) })) as (typeof reservations.$inferInsert)[]);
      if (data.finePayments.length) await tx.insert(finePayments).values(data.finePayments.map((r) => ({ ...r, paidAt: asDate(r.paidAt) })) as (typeof finePayments.$inferInsert)[]);
      if (data.activities.length) await tx.insert(activities).values(data.activities.map((r) => ({ ...r, createdAt: asDate(r.createdAt) })) as (typeof activities.$inferInsert)[]);
      for (const table of ["categories", "librarians", "books", "cadets", "loans", "reservations", "fine_payments", "activities"]) {
        await tx.execute(sql.raw(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT COUNT(*) FROM ${table}) > 0)`));
      }
    });
    return Response.json({ ok: true, message: "Backup restored successfully. Sign in with an account from the restored backup.", signedOut: true });
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) console.error("Restore failed:", error);
    return Response.json({ error: error instanceof HttpError ? error.message : "Restore failed. No changes were saved." }, { status });
  }
}
