import { db } from "@/db";
import { activities, books, cadets, categories, finePayments, librarians, loans, reservations, settings } from "@/db/schema";
import { desc } from "drizzle-orm";
import { getUser, HttpError, publicUser } from "@/lib/auth";
import { ensureInitialData } from "@/lib/demo";
import type { LibraryData, Snapshot } from "@/lib/types";

export async function getSnapshot(request: Request): Promise<Snapshot> {
  await ensureInitialData();
  const user = await getUser(request);
  const staff = await db.select().from(librarians).orderBy(desc(librarians.createdAt));
  if (staff.length && !user) throw new HttpError(401, "Sign in to access the library.");
  const [categoryRows, bookRows, cadetRows, loanRows, reservationRows, activityRows, paymentRows, settingRows] = await Promise.all([
    db.select().from(categories).orderBy(categories.name),
    db.select().from(books).orderBy(desc(books.createdAt), desc(books.id)),
    db.select().from(cadets).orderBy(desc(cadets.createdAt), desc(cadets.id)),
    db.select().from(loans).orderBy(desc(loans.createdAt), desc(loans.id)),
    db.select().from(reservations).orderBy(desc(reservations.createdAt), desc(reservations.id)),
    db.select().from(activities).orderBy(desc(activities.createdAt), desc(activities.id)),
    db.select().from(finePayments).orderBy(desc(finePayments.paidAt)),
    db.select().from(settings).limit(1),
  ]);
  const data = JSON.parse(JSON.stringify({
    categories: categoryRows, books: bookRows, cadets: cadetRows, loans: loanRows,
    reservations: reservationRows, activities: activityRows, payments: paymentRows,
    librarians: user ? staff.map(publicUser) : [], settings: settingRows[0],
  })) as LibraryData;
  return { data, me: user ? publicUser(user) : null, setupRequired: !staff.length,
    demoMode: bookRows.some((b) => b.isDemo) || cadetRows.some((c) => c.isDemo) };
}
