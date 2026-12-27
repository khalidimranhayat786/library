import { db } from "@/db";
import { activities, books, categories, librarians, settings } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { ensureOfflineSchema } from "@/lib/offline-schema";
import { hash } from "bcryptjs";
import { CATALOG_MARKER, catalogBooks } from "@/lib/catalog-seed";

const categoryNames = [
  "English Literature", "Urdu Literature", "Mathematics", "Physics", "Chemistry", "Biology",
  "Computer Science", "History and Geography", "General Knowledge", "Islamic Studies",
  "Military Studies", "Intelligence and Reasoning", "Competitive Examination Books",
  "Novels and Fiction", "Reference Books", "Science and Technology",
];
const colors = ["#7474c4", "#c28b62", "#3b81b2", "#7966ab", "#57a3a4", "#79a76b", "#4266ad", "#be9466", "#a285b5", "#43a68c", "#c2944f", "#727fac", "#9c79aa", "#ba7983", "#638ca4", "#5095a8"];

export async function ensureInitialData() {
  await ensureOfflineSchema();
  await db.transaction(async (tx) => {
    if (!process.env.MCS_OFFLINE_DB_DIR) await tx.execute(sql`select pg_advisory_xact_lock(47392418)`);
    await tx.insert(settings).values({ id: 1 }).onConflictDoNothing();
    const existingCategories = await tx.select({ id: categories.id }).from(categories).limit(1);
    if (!existingCategories.length) {
      await tx.insert(categories).values(categoryNames.map((name, i) => ({ name, color: colors[i], description: `Books in ${name}` }))).onConflictDoNothing();
    }
    // Web hosting: create the first administrator from environment variables, so that nobody
    // else can claim the admin account by registering first on a public address.
    const adminUser = process.env.ADMIN_USERNAME?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (adminUser && adminPassword && adminPassword.length >= 8) {
      const anyStaff = await tx.select({ id: librarians.id }).from(librarians).limit(1);
      if (!anyStaff.length) {
        await tx.insert(librarians).values({
          fullName: process.env.ADMIN_NAME?.trim() || "Library Administrator", username: adminUser,
          email: (process.env.ADMIN_EMAIL?.trim() || `${adminUser}@library.local`).toLowerCase(),
          passwordHash: await hash(adminPassword, 12), role: "admin", status: "active",
        }).onConflictDoNothing();
      }
    }
    // Import the library's own catalogue (Excel) once. A marker record stops it being
    // re-added after the librarians have edited or deleted books.
    const importedBefore = await tx.select({ id: activities.id }).from(activities).where(eq(activities.message, CATALOG_MARKER)).limit(1);
    if (importedBefore.length) return;
    const known = new Set((await tx.select({ name: categories.name }).from(categories)).map((c) => c.name.toLowerCase()));
    const missing = [...new Set(catalogBooks.map((b) => b.category).filter((name) => name && !known.has(name.toLowerCase())))];
    if (missing.length) {
      await tx.insert(categories).values(missing.map((name, i) => ({ name, color: colors[i % colors.length], description: `Books in ${name}` }))).onConflictDoNothing();
    }
    const catId = new Map((await tx.select().from(categories)).map((c) => [c.name.toLowerCase(), c.id]));
    for (let i = 0; i < catalogBooks.length; i += 1000) {
      await tx.insert(books).values(catalogBooks.slice(i, i + 1000).map((b) => ({
        code: b.code.toUpperCase(), title: b.title, author: b.author, categoryId: catId.get(b.category.toLowerCase()) ?? null,
        publisher: b.publisher, shelf: b.shelf, totalCopies: b.totalCopies, description: b.description, location: "Main Library",
      }))).onConflictDoNothing();
    }
    await tx.insert(activities).values({ type: "book", message: CATALOG_MARKER, entityType: "book" });
  });
}
