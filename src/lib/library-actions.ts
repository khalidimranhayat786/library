import { db } from "@/db";
import { activities, books, cadets, categories, finePayments, librarians, loans, reservations, sessions, settings } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { hash } from "bcryptjs";
import { assert, HttpError, requireAdmin, validatePhoto, type UserRow } from "@/lib/auth";
import { daysBetween, shiftDate, todayISO } from "@/lib/types";

const text = (value: unknown, label: string, max = 200, required = false) => {
  const result = String(value ?? "").trim();
  assert(!required || result.length > 0, `${label} is required.`);
  assert(result.length <= max, `${label} must be ${max} characters or less.`);
  return result;
};
const integer = (value: unknown, label: string, min = 0, max = 100000) => {
  const result = Number(value);
  assert(Number.isInteger(result) && result >= min && result <= max, `${label} must be between ${min} and ${max}.`);
  return result;
};
const idOf = (value: unknown) => integer(value, "Record ID", 1, 2000000000);
const dateOf = (value: unknown, label: string) => {
  const result = String(value ?? "");
  assert(/^\d{4}-\d{2}-\d{2}$/.test(result) && !Number.isNaN(Date.parse(`${result}T12:00:00Z`)) && new Date(`${result}T12:00:00Z`).toISOString().slice(0, 10) === result, `Enter a valid ${label.toLowerCase()}.`);
  return result;
};
const log = async (user: UserRow, type: string, message: string, entityType = "", entityId?: number) => {
  await db.insert(activities).values({ type, message, entityType, entityId, actorId: user.id });
};

async function saveBook(user: UserRow, input: Record<string, unknown>) {
  const id = input.id ? idOf(input.id) : null;
  const code = text(input.code, "Book ID", 80, true).toUpperCase();
  const title = text(input.title, "Title", 300, true);
  const author = text(input.author, "Author", 200, true);
  const categoryId = input.categoryId ? idOf(input.categoryId) : null;
  if (categoryId) assert((await db.select({ id: categories.id }).from(categories).where(eq(categories.id, categoryId)).limit(1)).length, "Choose a valid category.");
  const totalCopies = integer(input.totalCopies, "Total copies", 1);
  const lostCopies = integer(input.lostCopies ?? 0, "Lost copies");
  const damagedCopies = integer(input.damagedCopies ?? 0, "Damaged copies");
  assert(lostCopies + damagedCopies <= totalCopies, "Lost and damaged copies cannot exceed total copies.");
  const publicationYear = input.publicationYear ? integer(input.publicationYear, "Publication year", 1400, new Date().getFullYear() + 1) : null;
  const fields = {
    code, title, author, categoryId, totalCopies, lostCopies, damagedCopies, publicationYear,
    isbn: text(input.isbn, "ISBN", 50), publisher: text(input.publisher, "Publisher", 180),
    edition: text(input.edition, "Edition", 80), shelf: text(input.shelf, "Shelf", 80),
    rack: text(input.rack, "Rack", 80), location: text(input.location || "Main Library", "Location", 120),
    description: text(input.description, "Description", 3000), updatedAt: new Date(),
  };
  const saved = await db.transaction(async (tx) => {
    if (!id) {
      const [created] = await tx.insert(books).values({ ...fields, cover: validatePhoto(input.cover ?? null) }).returning();
      await tx.insert(activities).values({ type: "book", message: `${user.fullName} added ${title} (${code})`, entityType: "book", entityId: created.id, actorId: user.id });
      return created;
    }
    const [existing] = await tx.select().from(books).where(eq(books.id, id)).for("update").limit(1);
    assert(existing, "Book not found.", 404);
    const out = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.bookId, id), eq(loans.status, "issued")));
    const held = await tx.select({ id: reservations.id }).from(reservations).where(and(eq(reservations.bookId, id), eq(reservations.status, "approved")));
    assert(totalCopies >= lostCopies + damagedCopies + out.length + held.length, "Copies cannot be fewer than issued, reserved, lost and damaged copies combined.");
    const [updated] = await tx.update(books).set({ ...fields, cover: input.cover === undefined ? existing.cover : validatePhoto(input.cover) }).where(eq(books.id, id)).returning();
    await tx.insert(activities).values({ type: "book", message: `${user.fullName} updated ${title} (${code})`, entityType: "book", entityId: id, actorId: user.id });
    return updated;
  });
  return { book: saved, message: id ? "Book updated successfully." : "Book added to the collection." };
}

async function archiveBook(user: UserRow, input: Record<string, unknown>, archived: boolean) {
  const id = idOf(input.id);
  const [book] = await db.select().from(books).where(eq(books.id, id)).limit(1);
  assert(book, "Book not found.", 404);
  if (archived) {
    const open = await db.select({ id: loans.id }).from(loans).where(and(eq(loans.bookId, id), eq(loans.status, "issued"))).limit(1);
    assert(!open.length, "Return all issued copies before archiving this book.");
  }
  await db.update(books).set({ archived, updatedAt: new Date() }).where(eq(books.id, id));
  await log(user, "book", `${user.fullName} ${archived ? "archived" : "restored"} ${book.title}`, "book", id);
  return { message: archived ? "Book archived. Its history is preserved." : "Book restored to the collection." };
}

async function saveCadet(user: UserRow, input: Record<string, unknown>) {
  const id = input.id ? idOf(input.id) : null;
  const cadetId = text(input.cadetId, "Cadet ID", 80, true).toUpperCase();
  const fullName = text(input.fullName, "Full name", 180, true);
  const className = text(input.className, "Class", 60, true);
  const status = text(input.status || "active", "Status", 20);
  assert(["active", "inactive", "archived"].includes(status), "Invalid cadet status.");
  const fields = {
    cadetId, fullName, className, status,
    batch: text(input.batch, "Batch", 80), house: text(input.house, "House", 100),
    phone: text(input.phone, "Phone", 50), email: text(input.email, "Email", 255),
    notes: text(input.notes, "Notes", 3000), registeredAt: dateOf(input.registeredAt || todayISO(), "registration date"),
    updatedAt: new Date(),
  };
  const saved = await db.transaction(async (tx) => {
    if (!id) {
      const [created] = await tx.insert(cadets).values({ ...fields, photo: validatePhoto(input.photo ?? null) }).returning();
      await tx.insert(activities).values({ type: "cadet", message: `${user.fullName} registered cadet ${fullName}`, entityType: "cadet", entityId: created.id, actorId: user.id });
      return created;
    }
    const [existing] = await tx.select().from(cadets).where(eq(cadets.id, id)).for("update").limit(1);
    assert(existing, "Cadet not found.", 404);
    if (status === "archived") {
      const open = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.cadetId, id), eq(loans.status, "issued"))).limit(1);
      assert(!open.length, "Return this cadet's issued books before archiving the profile.");
    }
    const [updated] = await tx.update(cadets).set({ ...fields, photo: input.photo === undefined ? existing.photo : validatePhoto(input.photo) }).where(eq(cadets.id, id)).returning();
    await tx.insert(activities).values({ type: "cadet", message: `${user.fullName} updated cadet ${fullName}`, entityType: "cadet", entityId: id, actorId: user.id });
    return updated;
  });
  return { cadet: saved, message: id ? "Cadet profile updated." : "Cadet registered successfully." };
}

async function saveCategory(user: UserRow, input: Record<string, unknown>) {
  const id = input.id ? idOf(input.id) : null;
  const name = text(input.name, "Category name", 160, true);
  const description = text(input.description, "Description", 2000);
  const color = String(input.color || "#244f9c");
  assert(/^#[0-9a-fA-F]{6}$/.test(color), "Select a valid category color.");
  if (id) {
    const [updated] = await db.update(categories).set({ name, description, color }).where(eq(categories.id, id)).returning();
    assert(updated, "Category not found.", 404);
  } else await db.insert(categories).values({ name, description, color });
  await log(user, "category", `${user.fullName} ${id ? "updated" : "added"} category ${name}`, "category", id ?? undefined);
  return { message: id ? "Category updated." : "Category added." };
}
async function removeCategory(user: UserRow, input: Record<string, unknown>) {
  const id = idOf(input.id);
  const [category] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  assert(category, "Category not found.", 404);
  const linked = await db.select({ id: books.id }).from(books).where(eq(books.categoryId, id)).limit(1);
  assert(!linked.length, "Move this category's books before deleting it.");
  await db.delete(categories).where(eq(categories.id, id));
  await log(user, "category", `${user.fullName} removed category ${category.name}`, "category", id);
  return { message: "Category removed." };
}

async function issueBooks(user: UserRow, input: Record<string, unknown>) {
  const cadetId = idOf(input.cadetId);
  assert(Array.isArray(input.bookIds) && input.bookIds.length > 0, "Select at least one book.");
  const bookIds = (input.bookIds as unknown[]).map(idOf);
  assert(new Set(bookIds).size === bookIds.length, "Select each book only once.");
  const issueDate = dateOf(input.issueDate || todayISO(), "issue date");
  assert(issueDate <= todayISO(), "Issue date cannot be in the future.");
  return db.transaction(async (tx) => {
    const [cadet] = await tx.select().from(cadets).where(eq(cadets.id, cadetId)).for("update").limit(1);
    assert(cadet && cadet.status === "active", "Select an active cadet.");
    const [rules] = await tx.select().from(settings).limit(1);
    assert(rules, "Library settings are missing.", 500);
    const dueDate = dateOf(input.dueDate || shiftDate(issueDate, rules.borrowingDays), "due date");
    assert(dueDate > issueDate, "Due date must be after the issue date.");
    const open = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.cadetId, cadetId), eq(loans.status, "issued")));
    assert(open.length + bookIds.length <= rules.borrowingLimit, `Borrowing limit is ${rules.borrowingLimit} books per cadet. This cadet currently has ${open.length}.`);
    const issued = [];
    for (const bookId of bookIds) {
      const [book] = await tx.select().from(books).where(eq(books.id, bookId)).for("update").limit(1);
      assert(book && !book.archived, "One of the selected books is unavailable.");
      const active = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.bookId, bookId), eq(loans.status, "issued")));
      const held = await tx.select().from(reservations).where(and(eq(reservations.bookId, bookId), eq(reservations.status, "approved")));
      const ownHold = held.find((r) => r.cadetId === cadetId);
      assert(book.totalCopies - book.lostCopies - book.damagedCopies - active.length - held.length + (ownHold ? 1 : 0) > 0, `${book.title} has no available copies.`);
      const [loan] = await tx.insert(loans).values({ bookId, cadetId, issueDate, dueDate, issuedBy: user.id }).returning();
      if (ownHold) await tx.update(reservations).set({ status: "collected", processedBy: user.id }).where(eq(reservations.id, ownHold.id));
      await tx.insert(activities).values({ type: "issue", message: `${user.fullName} issued ${book.title} to ${cadet.fullName}`, entityType: "loan", entityId: loan.id, actorId: user.id });
      issued.push(loan);
    }
    return { message: `${issued.length} book${issued.length === 1 ? "" : "s"} issued to ${cadet.fullName}.`, loans: issued };
  });
}

async function returnBook(user: UserRow, input: Record<string, unknown>) {
  const id = idOf(input.id);
  const returnedAt = dateOf(input.returnedAt || todayISO(), "return date");
  const condition = text(input.condition || "returned", "Condition", 20);
  assert(["returned", "lost", "damaged"].includes(condition), "Choose a valid return condition.");
  assert(returnedAt <= todayISO(), "Return date cannot be in the future.");
  const conditionNote = text(input.conditionNote, "Condition note", 1000);
  return db.transaction(async (tx) => {
    const [loan] = await tx.select().from(loans).where(eq(loans.id, id)).for("update").limit(1);
    assert(loan && loan.status === "issued", "This book is not currently issued.");
    assert(returnedAt >= loan.issueDate, "Return date cannot precede the issue date.");
    const [book] = await tx.select().from(books).where(eq(books.id, loan.bookId)).for("update").limit(1);
    const [cadet] = await tx.select().from(cadets).where(eq(cadets.id, loan.cadetId)).limit(1);
    const [rules] = await tx.select().from(settings).limit(1);
    assert(book && cadet && rules, "Return record is incomplete.", 500);
    const overdueDays = daysBetween(loan.dueDate, returnedAt);
    const fineAmount = overdueDays * rules.finePerDay;
    const [updated] = await tx.update(loans).set({ returnedAt, status: condition, conditionNote,
      fineAmount, returnedBy: user.id }).where(eq(loans.id, id)).returning();
    if (condition === "lost") await tx.update(books).set({ lostCopies: book.lostCopies + 1, updatedAt: new Date() }).where(eq(books.id, book.id));
    if (condition === "damaged") await tx.update(books).set({ damagedCopies: book.damagedCopies + 1, updatedAt: new Date() }).where(eq(books.id, book.id));
    await tx.insert(activities).values({ type: condition === "returned" ? "return" : "alert",
      message: `${user.fullName} recorded ${book.title} as ${condition} for ${cadet.fullName}${fineAmount ? ` · Rs. ${fineAmount} fine` : ""}`,
      entityType: "loan", entityId: id, actorId: user.id });
    return { message: condition === "returned" ? "Book returned successfully." : `Book marked ${condition}.`, loan: updated, overdueDays, fineAmount };
  });
}

async function payFine(user: UserRow, input: Record<string, unknown>) {
  const id = idOf(input.id);
  const amount = integer(input.amount, "Payment amount", 1, 10000000);
  const note = text(input.note, "Payment note", 500);
  return db.transaction(async (tx) => {
    const [loan] = await tx.select().from(loans).where(eq(loans.id, id)).for("update").limit(1);
    assert(loan, "Loan not found.", 404);
    assert(loan.fineAmount - loan.finePaid >= amount, `Payment cannot exceed the outstanding balance of Rs. ${loan.fineAmount - loan.finePaid}.`);
    await tx.update(loans).set({ finePaid: loan.finePaid + amount }).where(eq(loans.id, id));
    const [payment] = await tx.insert(finePayments).values({ loanId: id, amount, receivedBy: user.id, note }).returning();
    await tx.insert(activities).values({ type: "fine", message: `${user.fullName} recorded a Rs. ${amount} fine payment`, entityType: "loan", entityId: id, actorId: user.id });
    return { message: `Payment of Rs. ${amount} recorded.`, payment };
  });
}

async function reserveBook(user: UserRow, input: Record<string, unknown>) {
  const bookId = idOf(input.bookId);
  const cadetId = idOf(input.cadetId);
  const reservedAt = dateOf(input.reservedAt || todayISO(), "reservation date");
  const expiresAt = input.expiresAt ? dateOf(input.expiresAt, "expiry date") : null;
  if (expiresAt) assert(expiresAt >= reservedAt, "Expiry date must be on or after the reservation date.");
  const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
  const [cadet] = await db.select().from(cadets).where(eq(cadets.id, cadetId)).limit(1);
  assert(book && !book.archived && cadet && cadet.status === "active", "Select an active cadet and book.");
  const existing = await db.select().from(reservations).where(and(eq(reservations.bookId, bookId), eq(reservations.cadetId, cadetId)));
  assert(!existing.some((r) => r.status === "pending" || r.status === "approved"), "This cadet already has an open reservation for this book.");
  const [reservation] = await db.insert(reservations).values({ bookId, cadetId, reservedAt, expiresAt,
    note: text(input.note, "Note", 500) }).returning();
  await log(user, "reservation", `${user.fullName} reserved ${book.title} for ${cadet.fullName}`, "reservation", reservation.id);
  return { message: "Reservation added to the queue.", reservation };
}

async function updateReservation(user: UserRow, input: Record<string, unknown>) {
  const id = idOf(input.id);
  const status = text(input.status, "Status", 20);
  assert(["approved", "cancelled", "collected"].includes(status), "Invalid reservation action.");
  return db.transaction(async (tx) => {
    const [reservation] = await tx.select().from(reservations).where(eq(reservations.id, id)).for("update").limit(1);
    assert(reservation, "Reservation not found.", 404);
    assert(["pending", "approved"].includes(reservation.status), "This reservation has already been processed.");
    const [book] = await tx.select().from(books).where(eq(books.id, reservation.bookId)).for("update").limit(1);
    const [cadet] = await tx.select().from(cadets).where(eq(cadets.id, reservation.cadetId)).limit(1);
    assert(book && cadet, "Reservation record is incomplete.", 500);
    if (status === "approved") {
      assert(reservation.status === "pending", "Only pending reservations can be approved.");
      assert(cadet.status === "active" && !book.archived, "Cadet or book is inactive.");
      const active = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.bookId, book.id), eq(loans.status, "issued")));
      const held = await tx.select({ id: reservations.id }).from(reservations).where(and(eq(reservations.bookId, book.id), eq(reservations.status, "approved")));
      assert(book.totalCopies - book.lostCopies - book.damagedCopies - active.length - held.length > 0, "No available copy to approve. Keep this reservation pending.");
    }
    let loan = null;
    if (status === "collected") {
      assert(reservation.status === "approved", "Approve the reservation before collection.");
      assert(!reservation.expiresAt || reservation.expiresAt >= todayISO(), "This reservation has expired. Cancel it and create a new one.");
      assert(cadet.status === "active" && !book.archived, "Cadet or book is inactive.");
      const [rules] = await tx.select().from(settings).limit(1);
      assert(rules, "Library settings are missing.", 500);
      const open = await tx.select({ id: loans.id }).from(loans).where(and(eq(loans.cadetId, cadet.id), eq(loans.status, "issued")));
      assert(open.length < rules.borrowingLimit, "This cadet has reached the borrowing limit.");
      const [created] = await tx.insert(loans).values({ bookId: book.id, cadetId: cadet.id,
        issueDate: todayISO(), dueDate: shiftDate(todayISO(), rules.borrowingDays), issuedBy: user.id }).returning();
      loan = created;
    }
    await tx.update(reservations).set({ status, processedBy: user.id }).where(eq(reservations.id, id));
    await tx.insert(activities).values({ type: "reservation", message: `${user.fullName} marked ${book.title} reservation for ${cadet.fullName} as ${status}`,
      entityType: "reservation", entityId: id, actorId: user.id });
    return { message: `Reservation ${status}.`, loan };
  });
}

async function saveStaff(user: UserRow, input: Record<string, unknown>) {
  requireAdmin(user);
  const id = input.id ? idOf(input.id) : null;
  const fullName = text(input.fullName, "Full name", 180, true);
  const username = text(input.username, "Username", 80, true).toLowerCase();
  const email = text(input.email, "Email", 255, true).toLowerCase();
  assert(/^[a-z0-9._-]{3,30}$/.test(username), "Username must be 3–30 characters (letters, numbers, . _ -).");
  assert(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Enter a valid email address.");
  const role = text(input.role || "librarian", "Role", 20);
  const status = text(input.status || "active", "Status", 20);
  assert(["admin", "librarian"].includes(role) && ["active", "inactive", "pending"].includes(status), "Invalid staff role or status.");
  assert(!id || id !== user.id || (role === "admin" && status === "active"), "You cannot remove your own administrator access.");
  const photo = input.photo === undefined ? undefined : validatePhoto(input.photo);
  if (id) {
    const [existing] = await db.select().from(librarians).where(eq(librarians.id, id)).limit(1);
    assert(existing, "Librarian not found.", 404);
    await db.update(librarians).set({ fullName, username, email, role, status,
      photo: photo === undefined ? existing.photo : photo }).where(eq(librarians.id, id));
    if (status !== "active") await db.delete(sessions).where(eq(sessions.librarianId, id));
  } else {
    const password = String(input.password ?? "");
    assert(password.length >= 8 && password.length <= 128, "Password must be at least 8 characters.");
    await db.insert(librarians).values({ fullName, username, email, role, status,
      photo: photo ?? null, passwordHash: await hash(password, 12) });
  }
  await log(user, "staff", `${user.fullName} ${id ? "updated" : "added"} librarian ${fullName}`, "librarian", id ?? undefined);
  return { message: id ? "Librarian updated." : "Librarian added." };
}
async function resetStaffPassword(user: UserRow, input: Record<string, unknown>) {
  requireAdmin(user);
  const id = idOf(input.id);
  const password = String(input.password ?? "");
  assert(password.length >= 8 && password.length <= 128, "Temporary password must be at least 8 characters.");
  const [staff] = await db.select().from(librarians).where(eq(librarians.id, id)).limit(1);
  assert(staff, "Librarian not found.", 404);
  await db.update(librarians).set({ passwordHash: await hash(password, 12) }).where(eq(librarians.id, id));
  await db.delete(sessions).where(eq(sessions.librarianId, id));
  await log(user, "staff", `${user.fullName} reset the password for ${staff.fullName}`, "librarian", id);
  return { message: "Password reset. Share the temporary password securely with the librarian." };
}

async function updateSettings(user: UserRow, input: Record<string, unknown>) {
  requireAdmin(user);
  const [existing] = await db.select().from(settings).limit(1);
  assert(existing, "Library settings are missing.", 500);
  const [updated] = await db.update(settings).set({
    libraryName: text(input.libraryName, "Library name", 180, true),
    institution: text(input.institution, "Institution", 180, true),
    tagline: text(input.tagline, "Tagline", 180),
    contact: text(input.contact, "Contact information", 180),
    borrowingDays: integer(input.borrowingDays, "Borrowing period", 1, 365),
    borrowingLimit: integer(input.borrowingLimit, "Borrowing limit", 1, 50),
    finePerDay: integer(input.finePerDay, "Fine per day", 0, 10000),
    logo: input.logo === undefined ? existing.logo : validatePhoto(input.logo),
    updatedAt: new Date(),
  }).where(eq(settings.id, existing.id)).returning();
  await log(user, "settings", `${user.fullName} updated library settings`);
  return { message: "Settings saved.", settings: updated };
}

async function clearDemo(user: UserRow) {
  requireAdmin(user);
  await db.transaction(async (tx) => {
    const demoBooks = await tx.select({ id: books.id }).from(books).where(eq(books.isDemo, true));
    const demoCadets = await tx.select({ id: cadets.id }).from(cadets).where(eq(cadets.isDemo, true));
    const bookIds = demoBooks.map((b) => b.id);
    const cadetIds = demoCadets.map((c) => c.id);
    const allLoans = await tx.select().from(loans);
    assert(!allLoans.some((l) => !l.isDemo && (bookIds.includes(l.bookId) || cadetIds.includes(l.cadetId))), "A real loan references demo data. Return or move it before clearing examples.");
    const allReservations = await tx.select().from(reservations);
    assert(!allReservations.some((r) => (bookIds.includes(r.bookId) || cadetIds.includes(r.cadetId)) && r.note !== "Demonstration reservation"), "A real reservation references demo data. Cancel it before clearing examples.");
    const demoLoans = allLoans.filter((l) => l.isDemo).map((l) => l.id);
    if (demoLoans.length) await tx.delete(finePayments).where(inArray(finePayments.loanId, demoLoans));
    if (bookIds.length) await tx.delete(reservations).where(inArray(reservations.bookId, bookIds));
    if (cadetIds.length) await tx.delete(reservations).where(inArray(reservations.cadetId, cadetIds));
    if (demoLoans.length) await tx.delete(loans).where(inArray(loans.id, demoLoans));
    if (cadetIds.length) await tx.delete(cadets).where(inArray(cadets.id, cadetIds));
    if (bookIds.length) await tx.delete(books).where(inArray(books.id, bookIds));
    await tx.delete(activities).where(eq(activities.isDemo, true));
    await tx.insert(activities).values({ type: "settings", message: `${user.fullName} removed demonstration records`, actorId: user.id });
  });
  return { message: "Demonstration records removed. Your real records remain intact." };
}

async function importBooks(user: UserRow, input: Record<string, unknown>) {
  assert(Array.isArray(input.rows) && input.rows.length > 0 && input.rows.length <= 500, "Import between 1 and 500 rows at a time.");
  const cats = await db.select().from(categories);
  const catMap = Object.fromEntries(cats.map((c) => [c.name.toLowerCase(), c.id]));
  let imported = 0;
  let skipped = 0;
  for (const item of input.rows as Record<string, unknown>[]) {
    const code = String(item.code ?? item["Book ID"] ?? "").trim().toUpperCase().slice(0, 80);
    const title = String(item.title ?? item.Title ?? "").trim().slice(0, 300);
    const author = String(item.author ?? item.Author ?? "").trim().slice(0, 200);
    const totalCopies = Number(item.totalCopies ?? item.Copies ?? 1);
    if (!code || !title || !author || !Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies > 100000) { skipped++; continue; }
    const categoryName = String(item.category ?? item.Category ?? "").trim().toLowerCase();
    const result = await db.insert(books).values({ code, title, author, totalCopies,
      categoryId: catMap[categoryName] ?? null, isbn: String(item.isbn ?? item.ISBN ?? "").slice(0, 50),
      publisher: String(item.publisher ?? item.Publisher ?? "").slice(0, 180),
      shelf: String(item.shelf ?? item.Shelf ?? "").slice(0, 80), location: "Main Library",
    }).onConflictDoNothing().returning({ id: books.id });
    if (result.length) imported++; else skipped++;
  }
  await log(user, "book", `${user.fullName} imported ${imported} books (${skipped} skipped)`);
  return { message: `Imported ${imported} books. ${skipped} skipped (invalid or duplicate).`, imported, skipped };
}

export async function performAction(user: UserRow, action: string, input: Record<string, unknown>) {
  switch (action) {
    case "saveBook": return saveBook(user, input);
    case "archiveBook": return archiveBook(user, input, true);
    case "restoreBook": return archiveBook(user, input, false);
    case "saveCadet": return saveCadet(user, input);
    case "saveCategory": return saveCategory(user, input);
    case "removeCategory": return removeCategory(user, input);
    case "issueBooks": return issueBooks(user, input);
    case "returnBook": return returnBook(user, input);
    case "payFine": return payFine(user, input);
    case "reserveBook": return reserveBook(user, input);
    case "reservationStatus": return updateReservation(user, input);
    case "saveStaff": return saveStaff(user, input);
    case "resetStaffPassword": return resetStaffPassword(user, input);
    case "saveSettings": return updateSettings(user, input);
    case "clearDemo": return clearDemo(user);
    case "importBooks": return importBooks(user, input);
    default: throw new HttpError(400, "Unknown library action.");
  }
}
