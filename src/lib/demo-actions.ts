import type { Activity, Book, Cadet, Category, FinePayment, LibraryData, Loan, Reservation, Snapshot } from "@/lib/types";
import { availableCopies, daysBetween, shiftDate, todayISO } from "@/lib/types";
import { createDemoSnapshot } from "@/lib/demo-fixtures";

const check = (value: unknown, message: string): asserts value => { if (!value) throw new Error(message); };
const stringValue = (value: unknown, label: string, max = 200, required = false) => {
  const result = String(value ?? "").trim();
  if (required && !result) throw new Error(`${label} is required.`);
  if (result.length > max) throw new Error(`${label} must be ${max} characters or less.`);
  return result;
};
const numberValue = (value: unknown, label: string, minimum = 0, maximum = 100000) => {
  const result = Number(value);
  if (!Number.isInteger(result) || result < minimum || result > maximum) throw new Error(`${label} must be between ${minimum} and ${maximum}.`);
  return result;
};
const idValue = (value: unknown) => numberValue(value, "Record ID", 1, 2000000000);
const dateValue = (value: unknown, label: string) => {
  const result = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result) || Number.isNaN(Date.parse(`${result}T12:00:00Z`)) || new Date(`${result}T12:00:00Z`).toISOString().slice(0, 10) !== result) throw new Error(`Enter a valid ${label.toLowerCase()}.`);
  return result;
};
const nextId = (rows: { id: number }[]) => Math.max(0, ...rows.map((row) => row.id)) + 1;
const imageValue = (value: unknown) => {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^data:image\/(png|jpeg|webp);base64,/.test(value) || value.length > 1_500_000) throw new Error("Choose a PNG, JPEG or WebP image smaller than 1 MB.");
  return value;
};

/** Demo mutations are browser-only. They must never call the real library API. */
export function performDemoAction(current: Snapshot, name: string, input: Record<string, unknown> = {}) {
  const data = JSON.parse(JSON.stringify(current.data)) as LibraryData;
  const me = { ...current.me! };
  const now = new Date().toISOString();
  const today = todayISO();
  const log = (type: string, message: string, entityType = "", entityId: number | null = null) => {
    const event: Activity = { id: nextId(data.activities), type, message, entityType, entityId, actorId: me.id, isDemo: true, createdAt: now };
    data.activities.unshift(event);
  };
  let result: Record<string, unknown> = {};

  switch (name) {
    case "saveBook": {
      const id = input.id ? idValue(input.id) : null;
      const previous = id ? data.books.find((book) => book.id === id) : null;
      if (id && !previous) throw new Error("Book not found.");
      const code = stringValue(input.code, "Book ID", 80, true).toUpperCase();
      const title = stringValue(input.title, "Title", 300, true);
      const author = stringValue(input.author, "Author", 200, true);
      if (data.books.some((book) => book.id !== id && book.code.toUpperCase() === code)) throw new Error("This Book ID is already in use.");
      const categoryId = input.categoryId ? idValue(input.categoryId) : null;
      if (categoryId && !data.categories.some((category) => category.id === categoryId)) throw new Error("Choose a valid category.");
      const totalCopies = numberValue(input.totalCopies, "Total copies", 1);
      const lostCopies = numberValue(input.lostCopies ?? 0, "Lost copies");
      const damagedCopies = numberValue(input.damagedCopies ?? 0, "Damaged copies");
      const out = data.loans.filter((loan) => loan.bookId === id && loan.status === "issued").length;
      const held = data.reservations.filter((item) => item.bookId === id && item.status === "approved").length;
      if (totalCopies < lostCopies + damagedCopies + out + held) throw new Error("Copies cannot be fewer than issued, reserved, lost and damaged copies combined.");
      const year = input.publicationYear ? numberValue(input.publicationYear, "Publication year", 1400, new Date().getFullYear() + 1) : null;
      const book: Book = { id: id ?? nextId(data.books), code, title, author, categoryId,
        isbn: stringValue(input.isbn, "ISBN", 50), publisher: stringValue(input.publisher, "Publisher", 180),
        edition: stringValue(input.edition, "Edition", 80), publicationYear: year,
        shelf: stringValue(input.shelf, "Shelf", 80), rack: stringValue(input.rack, "Rack", 80),
        location: stringValue(input.location || "Main Library", "Location", 120),
        description: stringValue(input.description, "Description", 3000),
        cover: input.cover === undefined ? previous?.cover ?? null : imageValue(input.cover),
        totalCopies, lostCopies, damagedCopies, archived: previous?.archived ?? false,
        isDemo: true, createdAt: previous?.createdAt ?? now, updatedAt: now };
      if (previous) data.books = data.books.map((item) => item.id === id ? book : item);
      else data.books.unshift(book);
      log("book", `${me.fullName} ${id ? "updated" : "added"} ${title} (${code})`, "book", book.id);
      result = { book, message: id ? "Demo book updated." : "Demo book added to the collection." };
      break;
    }
    case "archiveBook":
    case "restoreBook": {
      const id = idValue(input.id);
      const book = data.books.find((item) => item.id === id);
      if (!book) throw new Error("Book not found.");
      if (name === "archiveBook" && data.loans.some((loan) => loan.bookId === id && loan.status === "issued")) throw new Error("Return all issued copies before archiving this book.");
      book.archived = name === "archiveBook";
      book.updatedAt = now;
      log("book", `${me.fullName} ${book.archived ? "archived" : "restored"} ${book.title}`, "book", id);
      result = { message: book.archived ? "Demo book archived." : "Demo book restored." };
      break;
    }
    case "saveCadet": {
      const id = input.id ? idValue(input.id) : null;
      const previous = id ? data.cadets.find((cadet) => cadet.id === id) : null;
      if (id && !previous) throw new Error("Cadet not found.");
      const cadetId = stringValue(input.cadetId, "Cadet ID", 80, true).toUpperCase();
      const fullName = stringValue(input.fullName, "Full name", 180, true);
      const className = stringValue(input.className, "Class", 60, true);
      const status = stringValue(input.status || "active", "Status", 20);
      if (!["active", "inactive", "archived"].includes(status)) throw new Error("Invalid cadet status.");
      if (data.cadets.some((cadet) => cadet.id !== id && cadet.cadetId.toUpperCase() === cadetId)) throw new Error("This Cadet ID is already in use.");
      if (status === "archived" && data.loans.some((loan) => loan.cadetId === id && loan.status === "issued")) throw new Error("Return this cadet's issued books before archiving the profile.");
      const cadet: Cadet = { id: id ?? nextId(data.cadets), cadetId, fullName, className, status,
        batch: stringValue(input.batch, "Batch", 80), house: stringValue(input.house, "House", 100),
        phone: stringValue(input.phone, "Phone", 50), email: stringValue(input.email, "Email", 255),
        notes: stringValue(input.notes, "Notes", 3000),
        registeredAt: dateValue(input.registeredAt || today, "registration date"),
        photo: input.photo === undefined ? previous?.photo ?? null : imageValue(input.photo),
        isDemo: true, createdAt: previous?.createdAt ?? now, updatedAt: now };
      if (previous) data.cadets = data.cadets.map((item) => item.id === id ? cadet : item);
      else data.cadets.unshift(cadet);
      log("cadet", `${me.fullName} ${id ? "updated" : "registered"} cadet ${fullName}`, "cadet", cadet.id);
      result = { cadet, message: id ? "Demo cadet updated." : "Demo cadet registered." };
      break;
    }
    case "saveCategory": {
      const id = input.id ? idValue(input.id) : null;
      const previous = id ? data.categories.find((item) => item.id === id) : null;
      if (id && !previous) throw new Error("Category not found.");
      const categoryName = stringValue(input.name, "Category name", 160, true);
      if (data.categories.some((item) => item.id !== id && item.name.toLowerCase() === categoryName.toLowerCase())) throw new Error("This category already exists.");
      const color = String(input.color || "#315bc1");
      if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error("Select a valid category color.");
      const category: Category = { id: id ?? nextId(data.categories), name: categoryName, color,
        description: stringValue(input.description, "Description", 2000), createdAt: previous?.createdAt ?? now };
      if (previous) data.categories = data.categories.map((item) => item.id === id ? category : item);
      else data.categories.push(category);
      log("category", `${me.fullName} ${id ? "updated" : "added"} category ${categoryName}`, "category", category.id);
      result = { message: id ? "Demo category updated." : "Demo category added." };
      break;
    }
    case "removeCategory": {
      const id = idValue(input.id);
      const category = data.categories.find((item) => item.id === id);
      if (!category) throw new Error("Category not found.");
      if (data.books.some((book) => book.categoryId === id)) throw new Error("Move this category's books before deleting it.");
      data.categories = data.categories.filter((item) => item.id !== id);
      log("category", `${me.fullName} removed category ${category.name}`, "category", id);
      result = { message: "Demo category removed." };
      break;
    }
    case "issueBooks": {
      const cadetId = idValue(input.cadetId);
      const cadet = data.cadets.find((item) => item.id === cadetId && item.status === "active");
      if (!cadet) throw new Error("Select an active cadet.");
      if (!Array.isArray(input.bookIds) || !input.bookIds.length) throw new Error("Select at least one book.");
      const bookIds = input.bookIds.map(idValue);
      if (new Set(bookIds).size !== bookIds.length) throw new Error("Select each book only once.");
      const issueDate = dateValue(input.issueDate || today, "issue date");
      const dueDate = dateValue(input.dueDate || shiftDate(issueDate, data.settings.borrowingDays), "due date");
      if (issueDate > today || dueDate <= issueDate) throw new Error("Issue date cannot be in the future and due date must follow it.");
      const existing = data.loans.filter((loan) => loan.cadetId === cadetId && loan.status === "issued").length;
      if (existing + bookIds.length > data.settings.borrowingLimit) throw new Error(`Borrowing limit is ${data.settings.borrowingLimit} books per cadet. This cadet currently has ${existing}.`);
      const issued: Loan[] = [];
      for (const bookId of bookIds) {
        const book = data.books.find((item) => item.id === bookId && !item.archived);
        if (!book) throw new Error("One of the selected books is unavailable.");
        const held = data.reservations.filter((item) => item.bookId === bookId && item.status === "approved");
        const ownHold = held.find((item) => item.cadetId === cadetId);
        const out = data.loans.filter((loan) => loan.bookId === bookId && loan.status === "issued").length;
        if (book.totalCopies - book.lostCopies - book.damagedCopies - out - held.length + (ownHold ? 1 : 0) < 1) throw new Error(`${book.title} has no available copies.`);
        const loan: Loan = { id: nextId(data.loans), bookId, cadetId, issueDate, dueDate, returnedAt: null,
          status: "issued", conditionNote: "", fineAmount: 0, finePaid: 0, issuedBy: me.id, returnedBy: null, isDemo: true, createdAt: now };
        data.loans.unshift(loan);
        if (ownHold) { ownHold.status = "collected"; ownHold.processedBy = me.id; }
        log("issue", `${me.fullName} issued ${book.title} to ${cadet.fullName}`, "loan", loan.id);
        issued.push(loan);
      }
      result = { loans: issued, message: `${issued.length} demo book${issued.length === 1 ? "" : "s"} issued to ${cadet.fullName}.` };
      break;
    }
    case "returnBook": {
      const id = idValue(input.id);
      const loan = data.loans.find((item) => item.id === id && item.status === "issued");
      if (!loan) throw new Error("This book is not currently issued.");
      const returnedAt = dateValue(input.returnedAt || today, "return date");
      if (returnedAt < loan.issueDate || returnedAt > today) throw new Error("Return date must be between the issue date and today.");
      const condition = stringValue(input.condition || "returned", "Condition", 20);
      if (!["returned", "lost", "damaged"].includes(condition)) throw new Error("Choose a valid return condition.");
      const book = data.books.find((item) => item.id === loan.bookId)!;
      const cadet = data.cadets.find((item) => item.id === loan.cadetId)!;
      const overdueDays = daysBetween(loan.dueDate, returnedAt);
      loan.status = condition;
      loan.returnedAt = returnedAt;
      loan.returnedBy = me.id;
      loan.conditionNote = stringValue(input.conditionNote, "Condition note", 1000);
      loan.fineAmount = overdueDays * data.settings.finePerDay;
      if (condition === "lost") book.lostCopies++;
      if (condition === "damaged") book.damagedCopies++;
      book.updatedAt = now;
      log(condition === "returned" ? "return" : "alert", `${me.fullName} recorded ${book.title} as ${condition} for ${cadet.fullName}`, "loan", id);
      result = { message: condition === "returned" ? "Demo book returned." : `Demo book marked ${condition}.`, loan, overdueDays, fineAmount: loan.fineAmount };
      break;
    }
    case "payFine": {
      const id = idValue(input.id);
      const loan = data.loans.find((item) => item.id === id);
      if (!loan) throw new Error("Loan not found.");
      const amount = numberValue(input.amount, "Payment amount", 1, 10000000);
      if (amount > loan.fineAmount - loan.finePaid) throw new Error(`Payment cannot exceed the outstanding balance of Rs. ${loan.fineAmount - loan.finePaid}.`);
      loan.finePaid += amount;
      const payment: FinePayment = { id: nextId(data.payments), loanId: id, amount, receivedBy: me.id,
        paidAt: now, note: stringValue(input.note, "Payment note", 500) };
      data.payments.unshift(payment);
      log("fine", `${me.fullName} recorded a Rs. ${amount} demo fine payment`, "loan", id);
      result = { message: `Demo payment of Rs. ${amount} recorded.`, payment };
      break;
    }
    case "reserveBook": {
      const bookId = idValue(input.bookId);
      const cadetId = idValue(input.cadetId);
      const book = data.books.find((item) => item.id === bookId && !item.archived);
      const cadet = data.cadets.find((item) => item.id === cadetId && item.status === "active");
      if (!book || !cadet) throw new Error("Select an active cadet and book.");
      if (data.reservations.some((item) => item.bookId === bookId && item.cadetId === cadetId && ["pending", "approved"].includes(item.status))) throw new Error("This cadet already has an open reservation for this book.");
      const reservedAt = dateValue(input.reservedAt || today, "reservation date");
      const expiresAt = input.expiresAt ? dateValue(input.expiresAt, "expiry date") : null;
      if (expiresAt && expiresAt < reservedAt) throw new Error("Expiry date must be on or after the reservation date.");
      const reservation: Reservation = { id: nextId(data.reservations), bookId, cadetId, status: "pending", reservedAt, expiresAt,
        processedBy: null, note: stringValue(input.note, "Note", 500), createdAt: now };
      data.reservations.unshift(reservation);
      log("reservation", `${me.fullName} reserved ${book.title} for ${cadet.fullName}`, "reservation", reservation.id);
      result = { message: "Demo reservation added to the queue.", reservation };
      break;
    }
    case "reservationStatus": {
      const id = idValue(input.id);
      const status = stringValue(input.status, "Status", 20);
      const reservation = data.reservations.find((item) => item.id === id);
      if (!reservation || !["pending", "approved"].includes(reservation.status)) throw new Error("This reservation has already been processed.");
      if (!["approved", "cancelled", "collected"].includes(status)) throw new Error("Invalid reservation action.");
      const book = data.books.find((item) => item.id === reservation.bookId)!;
      const cadet = data.cadets.find((item) => item.id === reservation.cadetId)!;
      let loan: Loan | null = null;
      if (status === "approved") {
        if (reservation.status !== "pending") throw new Error("Only pending reservations can be approved.");
        if (cadet.status !== "active" || book.archived || availableCopies(book, data) < 1) throw new Error("No available copy to approve. Keep this reservation pending.");
      }
      if (status === "collected") {
        if (reservation.status !== "approved") throw new Error("Approve the reservation before collection.");
        if (reservation.expiresAt && reservation.expiresAt < today) throw new Error("This reservation has expired.");
        if (cadet.status !== "active" || book.archived) throw new Error("Cadet or book is inactive.");
        const open = data.loans.filter((item) => item.cadetId === cadet.id && item.status === "issued").length;
        if (open >= data.settings.borrowingLimit) throw new Error("This cadet has reached the borrowing limit.");
        loan = { id: nextId(data.loans), bookId: book.id, cadetId: cadet.id, issueDate: today,
          dueDate: shiftDate(today, data.settings.borrowingDays), returnedAt: null, status: "issued", conditionNote: "",
          fineAmount: 0, finePaid: 0, issuedBy: me.id, returnedBy: null, isDemo: true, createdAt: now };
        data.loans.unshift(loan);
      }
      reservation.status = status;
      reservation.processedBy = me.id;
      log("reservation", `${me.fullName} marked ${book.title} reservation for ${cadet.fullName} as ${status}`, "reservation", id);
      result = { message: `Demo reservation ${status}.`, loan };
      break;
    }
    case "saveSettings": {
      data.settings = { ...data.settings,
        libraryName: stringValue(input.libraryName, "Library name", 180, true),
        institution: stringValue(input.institution, "Institution", 180, true),
        tagline: stringValue(input.tagline, "Tagline", 180), contact: stringValue(input.contact, "Contact information", 180),
        borrowingDays: numberValue(input.borrowingDays, "Borrowing period", 1, 365),
        borrowingLimit: numberValue(input.borrowingLimit, "Borrowing limit", 1, 50),
        finePerDay: numberValue(input.finePerDay, "Fine per day", 0, 10000),
        logo: input.logo === undefined ? data.settings.logo : imageValue(input.logo), updatedAt: now };
      log("settings", `${me.fullName} updated demo library settings`);
      result = { message: "Demo settings saved.", settings: data.settings };
      break;
    }
    case "updateDemoProfile": {
      const fullName = stringValue(input.fullName, "Full name", 180, true);
      const email = stringValue(input.email, "Email", 255, true).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
      me.fullName = fullName;
      me.email = email;
      me.photo = input.photo === undefined ? me.photo : imageValue(input.photo);
      data.librarians = [me];
      log("staff", `${fullName} updated the demo profile`, "librarian", me.id);
      result = { message: "Demo profile updated.", user: me };
      break;
    }
    case "importBooks": {
      if (!Array.isArray(input.rows) || !input.rows.length || input.rows.length > 500) throw new Error("Import between 1 and 500 rows at a time.");
      let imported = 0;
      let skipped = 0;
      for (const raw of input.rows) {
        const row = raw as Record<string, unknown>;
        const code = String(row.code ?? row["Book ID"] ?? "").trim().toUpperCase().slice(0, 80);
        const title = String(row.title ?? row.Title ?? "").trim().slice(0, 300);
        const author = String(row.author ?? row.Author ?? "").trim().slice(0, 200);
        const totalCopies = Number(row.totalCopies ?? row.Copies ?? 1);
        if (!code || !title || !author || !Number.isInteger(totalCopies) || totalCopies < 1 || totalCopies > 100000 || data.books.some((book) => book.code === code)) { skipped++; continue; }
        const categoryId = data.categories.find((item) => item.name.toLowerCase() === String(row.category ?? row.Category ?? "").toLowerCase())?.id ?? null;
        data.books.unshift({ id: nextId(data.books), code, title, author, categoryId, totalCopies,
          isbn: String(row.isbn ?? row.ISBN ?? "").slice(0, 50), publisher: String(row.publisher ?? row.Publisher ?? "").slice(0, 180),
          edition: "", publicationYear: null, shelf: String(row.shelf ?? row.Shelf ?? "").slice(0, 80), rack: "",
          location: "Main Library", description: "Imported demo title", cover: null, lostCopies: 0, damagedCopies: 0,
          archived: false, isDemo: true, createdAt: now, updatedAt: now });
        imported++;
      }
      log("book", `${me.fullName} imported ${imported} demo books (${skipped} skipped)`);
      result = { message: `Imported ${imported} demo books. ${skipped} skipped.`, imported, skipped };
      break;
    }
    case "clearDemo":
      return { snapshot: createDemoSnapshot(), result: { message: "Demo workspace reset to its original sample data." } };
    default:
      throw new Error("This operation is only available to a real librarian account.");
  }

  return { snapshot: { ...current, me, data }, result };
}
