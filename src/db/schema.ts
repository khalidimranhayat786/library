import { boolean, date, index, integer, pgTable, serial, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description").notNull().default(""),
  color: varchar("color", { length: 20 }).notNull().default("#244f9c"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("categories_name_unique").on(t.name)]);

export const librarians = pgTable("librarians", {
  id: serial("id").primaryKey(),
  fullName: varchar("full_name", { length: 180 }).notNull(),
  username: varchar("username", { length: 80 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  role: varchar("role", { length: 20 }).notNull().default("librarian"),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  photo: text("photo"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
}, (t) => [uniqueIndex("librarians_username_unique").on(t.username), uniqueIndex("librarians_email_unique").on(t.email)]);

export const sessions = pgTable("sessions", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  librarianId: integer("librarian_id").notNull().references(() => librarians.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sessions_librarian_idx").on(t.librarianId)]);

export const books = pgTable("books", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 80 }).notNull(),
  title: varchar("title", { length: 300 }).notNull(),
  author: varchar("author", { length: 200 }).notNull(),
  categoryId: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
  isbn: varchar("isbn", { length: 50 }).notNull().default(""),
  publisher: varchar("publisher", { length: 180 }).notNull().default(""),
  edition: varchar("edition", { length: 80 }).notNull().default(""),
  publicationYear: integer("publication_year"),
  shelf: varchar("shelf", { length: 80 }).notNull().default(""),
  rack: varchar("rack", { length: 80 }).notNull().default(""),
  location: varchar("location", { length: 120 }).notNull().default("Main Library"),
  description: text("description").notNull().default(""),
  cover: text("cover"),
  totalCopies: integer("total_copies").notNull().default(1),
  lostCopies: integer("lost_copies").notNull().default(0),
  damagedCopies: integer("damaged_copies").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("books_code_unique").on(t.code), index("books_title_idx").on(t.title)]);

export const cadets = pgTable("cadets", {
  id: serial("id").primaryKey(),
  cadetId: varchar("cadet_id", { length: 80 }).notNull(),
  fullName: varchar("full_name", { length: 180 }).notNull(),
  className: varchar("class_name", { length: 60 }).notNull(),
  batch: varchar("batch", { length: 80 }).notNull().default(""),
  house: varchar("house", { length: 100 }).notNull().default(""),
  photo: text("photo"),
  phone: varchar("phone", { length: 50 }).notNull().default(""),
  email: varchar("email", { length: 255 }).notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  registeredAt: date("registered_at").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("cadets_cadet_id_unique").on(t.cadetId), index("cadets_name_idx").on(t.fullName)]);

export const loans = pgTable("loans", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => books.id),
  cadetId: integer("cadet_id").notNull().references(() => cadets.id),
  issueDate: date("issue_date").notNull(),
  dueDate: date("due_date").notNull(),
  returnedAt: date("returned_at"),
  status: varchar("status", { length: 20 }).notNull().default("issued"),
  conditionNote: text("condition_note").notNull().default(""),
  fineAmount: integer("fine_amount").notNull().default(0),
  finePaid: integer("fine_paid").notNull().default(0),
  issuedBy: integer("issued_by").references(() => librarians.id, { onDelete: "set null" }),
  returnedBy: integer("returned_by").references(() => librarians.id, { onDelete: "set null" }),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("loans_cadet_idx").on(t.cadetId), index("loans_book_idx").on(t.bookId), index("loans_status_idx").on(t.status)]);

export const finePayments = pgTable("fine_payments", {
  id: serial("id").primaryKey(),
  loanId: integer("loan_id").notNull().references(() => loans.id),
  amount: integer("amount").notNull(),
  receivedBy: integer("received_by").references(() => librarians.id, { onDelete: "set null" }),
  paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note").notNull().default(""),
}, (t) => [index("fine_payments_loan_idx").on(t.loanId)]);

export const reservations = pgTable("reservations", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().references(() => books.id),
  cadetId: integer("cadet_id").notNull().references(() => cadets.id),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  reservedAt: date("reserved_at").notNull(),
  expiresAt: date("expires_at"),
  processedBy: integer("processed_by").references(() => librarians.id, { onDelete: "set null" }),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("reservations_book_idx").on(t.bookId), index("reservations_cadet_idx").on(t.cadetId)]);

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  type: varchar("type", { length: 40 }).notNull(),
  message: text("message").notNull(),
  entityType: varchar("entity_type", { length: 40 }).notNull().default(""),
  entityId: integer("entity_id"),
  actorId: integer("actor_id").references(() => librarians.id, { onDelete: "set null" }),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("activities_created_idx").on(t.createdAt)]);

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  libraryName: varchar("library_name", { length: 180 }).notNull().default("Mudasir Riaz Library"),
  institution: varchar("institution", { length: 180 }).notNull().default("Military College Sui"),
  tagline: varchar("tagline", { length: 180 }).notNull().default("Knowledge, Discipline and Excellence."),
  contact: varchar("contact", { length: 180 }).notNull().default("Sui, Balochistan, Pakistan"),
  borrowingDays: integer("borrowing_days").notNull().default(14),
  borrowingLimit: integer("borrowing_limit").notNull().default(3),
  finePerDay: integer("fine_per_day").notNull().default(10),
  logo: text("logo"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
