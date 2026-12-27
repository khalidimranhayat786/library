import type { Activity, Book, Cadet, Category, Librarian, Loan, Reservation, Snapshot } from "@/lib/types";
import { shiftDate, todayISO } from "@/lib/types";

const subjects = [
  ["English Literature", "#7474c4"], ["Urdu Literature", "#c28b62"], ["Mathematics", "#3b81b2"],
  ["Physics", "#7966ab"], ["Chemistry", "#57a3a4"], ["Biology", "#79a76b"],
  ["Computer Science", "#4266ad"], ["History and Geography", "#be9466"], ["General Knowledge", "#a285b5"],
  ["Islamic Studies", "#43a68c"], ["Military Studies", "#c2944f"], ["Intelligence and Reasoning", "#727fac"],
  ["Competitive Examination Books", "#9c79aa"], ["Novels and Fiction", "#ba7983"],
  ["Reference Books", "#638ca4"], ["Science and Technology", "#5095a8"],
] as const;

export function createDemoSnapshot(): Snapshot {
  const today = todayISO();
  const now = new Date().toISOString();
  const date = (offset: number) => shiftDate(today, offset);
  const stamp = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString();
  const me: Librarian = { id: -1, fullName: "Demo Librarian", username: "demo", email: "demo@local.invalid",
    role: "demo", status: "active", photo: null, createdAt: now, lastLoginAt: now };
  const categories: Category[] = subjects.map(([name, color], index) => ({ id: index + 1, name,
    description: `Explore ${name} titles`, color, createdAt: now }));
  const categoryId = (name: string) => categories.find((category) => category.name === name)?.id ?? null;
  const sampleBooks = [
    ["The Art of War", "Sun Tzu", "Military Studies", 8, "A-01", 2005],
    ["A Brief History of Time", "Stephen Hawking", "Science and Technology", 5, "B-04", 1988],
    ["The Alchemist", "Paulo Coelho", "Novels and Fiction", 7, "C-02", 1988],
    ["Fundamentals of Physics", "Halliday, Resnick & Walker", "Physics", 6, "B-06", 2018],
    ["Pakistan: A Hard Country", "Anatol Lieven", "History and Geography", 4, "D-01", 2012],
    ["Introduction to Algorithms", "Cormen, Leiserson & Rivest", "Computer Science", 5, "E-03", 2022],
    ["To Kill a Mockingbird", "Harper Lee", "English Literature", 6, "C-04", 1960],
    ["The Story of Pakistan", "S. M. Burke", "History and Geography", 5, "D-03", 1967],
    ["Campbell Biology", "Lisa A. Urry", "Biology", 5, "B-08", 2020],
    ["Oxford Advanced Learner's Dictionary", "Oxford University Press", "Reference Books", 9, "R-01", 2020],
    ["Mathematics for Class XI", "K. C. Sinha", "Mathematics", 10, "B-02", 2021],
    ["Atomic Habits", "James Clear", "General Knowledge", 6, "F-03", 2018],
  ] as const;
  const books: Book[] = sampleBooks.map(([title, author, subject, totalCopies, shelf, publicationYear], index) => ({
    id: index + 1, code: `DEMO-${String(index + 1).padStart(3, "0")}`, title, author,
    categoryId: categoryId(subject), isbn: "", publisher: "Library demonstration", edition: "", publicationYear,
    shelf, rack: shelf.split("-")[0], location: "Main Library", description: "Illustrative demonstration record.",
    cover: null, totalCopies, lostCopies: index === 11 ? 1 : 0, damagedCopies: index === 4 ? 1 : 0,
    archived: false, isDemo: true, createdAt: stamp(-index - 2), updatedAt: stamp(-index - 2),
  }));
  const names = [
    ["MCS-24-101", "Ahmed Raza", "XI", "2024–26", "Jinnah House"],
    ["MCS-24-102", "Muhammad Hamza", "XII", "2024–26", "Haider House"],
    ["MCS-24-103", "Ali Hassan", "X", "2024–26", "Sher Shah House"],
    ["MCS-25-104", "Usman Tariq", "IX", "2025–27", "Liaqat House"],
    ["MCS-25-105", "Bilal Khan", "XI", "2025–27", "Jinnah House"],
    ["MCS-25-106", "Saad Ahmed", "X", "2025–27", "Haider House"],
  ] as const;
  const cadets: Cadet[] = names.map(([cadetId, fullName, className, batch, house], index) => ({
    id: index + 1, cadetId, fullName, className, batch, house, photo: null, phone: "", email: "", notes: "",
    status: "active", registeredAt: date(-35 - index * 8), isDemo: true, createdAt: stamp(-35 - index * 8), updatedAt: stamp(-35 - index * 8),
  }));
  const loanRows = [
    { bookId: 1, cadetId: 1, issue: -7, due: 7, status: "issued" },
    { bookId: 2, cadetId: 2, issue: -19, due: -5, status: "issued" },
    { bookId: 4, cadetId: 3, issue: -17, due: -3, status: "issued" },
    { bookId: 3, cadetId: 4, issue: -2, due: 12, status: "issued" },
    { bookId: 6, cadetId: 1, issue: -12, due: 2, returned: 0, status: "returned" },
    { bookId: 9, cadetId: 5, issue: -20, due: -6, returned: -1, status: "returned", fine: 50, paid: 20 },
    { bookId: 12, cadetId: 6, issue: -29, due: -15, returned: -10, status: "lost", fine: 50 },
    { bookId: 5, cadetId: 4, issue: -25, due: -11, returned: -8, status: "damaged", fine: 30 },
  ];
  const loans: Loan[] = loanRows.map((row, index) => ({
    id: index + 1, bookId: row.bookId, cadetId: row.cadetId, issueDate: date(row.issue), dueDate: date(row.due),
    returnedAt: row.returned === undefined ? null : date(row.returned), status: row.status,
    conditionNote: row.status === "lost" || row.status === "damaged" ? "Demonstration condition record" : "",
    fineAmount: row.fine ?? 0, finePaid: row.paid ?? 0, issuedBy: me.id, returnedBy: row.returned === undefined ? null : me.id,
    isDemo: true, createdAt: stamp(row.issue),
  }));
  const reservations: Reservation[] = [
    { id: 1, bookId: 8, cadetId: 3, status: "pending", reservedAt: today, expiresAt: date(7), processedBy: null, note: "Demonstration reservation", createdAt: now },
    { id: 2, bookId: 10, cadetId: 5, status: "approved", reservedAt: date(-1), expiresAt: date(6), processedBy: me.id, note: "Demonstration reservation", createdAt: stamp(-1) },
  ];
  const activityRows = [
    ["return", "Introduction to Algorithms was returned by Ahmed Raza", "loan", 5, 0],
    ["issue", "The Alchemist was issued to Usman Tariq", "loan", 4, -2],
    ["reservation", "Oxford Dictionary reserved for Bilal Khan", "reservation", 2, -3],
    ["alert", "A Brief History of Time is overdue", "loan", 2, -5],
    ["book", "New titles were added to the demonstration collection", "book", 1, -7],
  ] as const;
  const activities: Activity[] = activityRows.map(([type, message, entityType, entityId, offset], index) => ({
    id: index + 1, type, message, entityType, entityId, actorId: me.id, isDemo: true, createdAt: stamp(offset),
  }));
  return {
    me, setupRequired: false, demoMode: true,
    data: { categories, books, cadets, loans, reservations, activities,
      payments: [{ id: 1, loanId: 6, amount: 20, receivedBy: me.id, paidAt: stamp(-1), note: "Demonstration payment" }],
      librarians: [me],
      settings: { id: 1, libraryName: "Mudasir Riaz Library · Demo", institution: "Military College Sui",
        tagline: "Knowledge, Discipline and Excellence.", contact: "Sui, Balochistan, Pakistan",
        borrowingDays: 14, borrowingLimit: 3, finePerDay: 10, logo: null, updatedAt: now },
    },
  };
}
