export type Category = { id: number; name: string; description: string; color: string; createdAt: string };
export type Book = {
  id: number; code: string; title: string; author: string; categoryId: number | null;
  isbn: string; publisher: string; edition: string; publicationYear: number | null;
  shelf: string; rack: string; location: string; description: string; cover: string | null;
  totalCopies: number; lostCopies: number; damagedCopies: number; archived: boolean;
  isDemo: boolean; createdAt: string; updatedAt: string;
};
export type Cadet = {
  id: number; cadetId: string; fullName: string; className: string; batch: string; house: string;
  photo: string | null; phone: string; email: string; notes: string; status: string;
  registeredAt: string; isDemo: boolean; createdAt: string; updatedAt: string;
};
export type Loan = {
  id: number; bookId: number; cadetId: number; issueDate: string; dueDate: string;
  returnedAt: string | null; status: string; conditionNote: string; fineAmount: number;
  finePaid: number; issuedBy: number | null; returnedBy: number | null;
  isDemo: boolean; createdAt: string;
};
export type Reservation = {
  id: number; bookId: number; cadetId: number; status: string; reservedAt: string;
  expiresAt: string | null; processedBy: number | null; note: string; createdAt: string;
};
export type Activity = {
  id: number; type: string; message: string; entityType: string; entityId: number | null;
  actorId: number | null; isDemo: boolean; createdAt: string;
};
export type FinePayment = {
  id: number; loanId: number; amount: number; receivedBy: number | null; paidAt: string; note: string;
};
export type Librarian = {
  id: number; fullName: string; username: string; email: string; role: string; status: string;
  photo: string | null; createdAt: string; lastLoginAt: string | null;
};
export type LibrarySettings = {
  id: number; libraryName: string; institution: string; tagline: string; contact: string;
  borrowingDays: number; borrowingLimit: number; finePerDay: number; logo: string | null; updatedAt: string;
};
export type LibraryData = {
  categories: Category[]; books: Book[]; cadets: Cadet[]; loans: Loan[];
  reservations: Reservation[]; activities: Activity[]; payments: FinePayment[];
  librarians: Librarian[]; settings: LibrarySettings;
};
export type Snapshot = { data: LibraryData; me: Librarian | null; setupRequired: boolean; demoMode: boolean };

const pad2 = (value: number) => String(value).padStart(2, "0");
/** Today's date in the computer's own time zone (UTC would be "yesterday" in Pakistan before 05:00). */
export const todayISO = () => { const now = new Date(); return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`; };
export function shiftDate(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(start: string, end: string) {
  return Math.max(0, Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400000));
}
export function availableCopies(book: Book, data: Pick<LibraryData, "loans" | "reservations">) {
  const out = data.loans.filter((l) => l.bookId === book.id && l.status === "issued").length;
  const held = data.reservations.filter((r) => r.bookId === book.id && r.status === "approved").length;
  return Math.max(0, book.totalCopies - book.lostCopies - book.damagedCopies - out - held);
}
export function formatDate(value?: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!value) return "—";
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("en-PK", options ?? { day: "2-digit", month: "short", year: "numeric" });
}
export const money = (value: number) => `Rs. ${Number(value || 0).toLocaleString("en-PK")}`;
