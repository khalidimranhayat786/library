CREATE TABLE "activities" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" varchar(40) NOT NULL,
	"message" text NOT NULL,
	"entity_type" varchar(40) DEFAULT '' NOT NULL,
	"entity_id" integer,
	"actor_id" integer,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "books" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(80) NOT NULL,
	"title" varchar(300) NOT NULL,
	"author" varchar(200) NOT NULL,
	"category_id" integer,
	"isbn" varchar(50) DEFAULT '' NOT NULL,
	"publisher" varchar(180) DEFAULT '' NOT NULL,
	"edition" varchar(80) DEFAULT '' NOT NULL,
	"publication_year" integer,
	"shelf" varchar(80) DEFAULT '' NOT NULL,
	"rack" varchar(80) DEFAULT '' NOT NULL,
	"location" varchar(120) DEFAULT 'Main Library' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"cover" text,
	"total_copies" integer DEFAULT 1 NOT NULL,
	"lost_copies" integer DEFAULT 0 NOT NULL,
	"damaged_copies" integer DEFAULT 0 NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cadets" (
	"id" serial PRIMARY KEY NOT NULL,
	"cadet_id" varchar(80) NOT NULL,
	"full_name" varchar(180) NOT NULL,
	"class_name" varchar(60) NOT NULL,
	"batch" varchar(80) DEFAULT '' NOT NULL,
	"house" varchar(100) DEFAULT '' NOT NULL,
	"photo" text,
	"phone" varchar(50) DEFAULT '' NOT NULL,
	"email" varchar(255) DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"status" varchar(20) DEFAULT 'active' NOT NULL,
	"registered_at" date NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color" varchar(20) DEFAULT '#244f9c' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fine_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"loan_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"received_by" integer,
	"paid_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "librarians" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" varchar(180) NOT NULL,
	"username" varchar(80) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"role" varchar(20) DEFAULT 'librarian' NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"photo" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" integer NOT NULL,
	"cadet_id" integer NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"returned_at" date,
	"status" varchar(20) DEFAULT 'issued' NOT NULL,
	"condition_note" text DEFAULT '' NOT NULL,
	"fine_amount" integer DEFAULT 0 NOT NULL,
	"fine_paid" integer DEFAULT 0 NOT NULL,
	"issued_by" integer,
	"returned_by" integer,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" serial PRIMARY KEY NOT NULL,
	"book_id" integer NOT NULL,
	"cadet_id" integer NOT NULL,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"reserved_at" date NOT NULL,
	"expires_at" date,
	"processed_by" integer,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"librarian_id" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"library_name" varchar(180) DEFAULT 'Mudasir Riaz Library' NOT NULL,
	"institution" varchar(180) DEFAULT 'Military College Sui' NOT NULL,
	"tagline" varchar(180) DEFAULT 'Knowledge, Discipline and Excellence.' NOT NULL,
	"contact" varchar(180) DEFAULT 'Sui, Balochistan, Pakistan' NOT NULL,
	"borrowing_days" integer DEFAULT 14 NOT NULL,
	"borrowing_limit" integer DEFAULT 3 NOT NULL,
	"fine_per_day" integer DEFAULT 10 NOT NULL,
	"logo" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activities" ADD CONSTRAINT "activities_actor_id_librarians_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."librarians"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine_payments" ADD CONSTRAINT "fine_payments_loan_id_loans_id_fk" FOREIGN KEY ("loan_id") REFERENCES "public"."loans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fine_payments" ADD CONSTRAINT "fine_payments_received_by_librarians_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."librarians"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_cadet_id_cadets_id_fk" FOREIGN KEY ("cadet_id") REFERENCES "public"."cadets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_issued_by_librarians_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."librarians"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_returned_by_librarians_id_fk" FOREIGN KEY ("returned_by") REFERENCES "public"."librarians"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_cadet_id_cadets_id_fk" FOREIGN KEY ("cadet_id") REFERENCES "public"."cadets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_processed_by_librarians_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."librarians"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_librarian_id_librarians_id_fk" FOREIGN KEY ("librarian_id") REFERENCES "public"."librarians"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activities_created_idx" ON "activities" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "books_code_unique" ON "books" USING btree ("code");--> statement-breakpoint
CREATE INDEX "books_title_idx" ON "books" USING btree ("title");--> statement-breakpoint
CREATE UNIQUE INDEX "cadets_cadet_id_unique" ON "cadets" USING btree ("cadet_id");--> statement-breakpoint
CREATE INDEX "cadets_name_idx" ON "cadets" USING btree ("full_name");--> statement-breakpoint
CREATE UNIQUE INDEX "categories_name_unique" ON "categories" USING btree ("name");--> statement-breakpoint
CREATE INDEX "fine_payments_loan_idx" ON "fine_payments" USING btree ("loan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "librarians_username_unique" ON "librarians" USING btree ("username");--> statement-breakpoint
CREATE UNIQUE INDEX "librarians_email_unique" ON "librarians" USING btree ("email");--> statement-breakpoint
CREATE INDEX "loans_cadet_idx" ON "loans" USING btree ("cadet_id");--> statement-breakpoint
CREATE INDEX "loans_book_idx" ON "loans" USING btree ("book_id");--> statement-breakpoint
CREATE INDEX "loans_status_idx" ON "loans" USING btree ("status");--> statement-breakpoint
CREATE INDEX "reservations_book_idx" ON "reservations" USING btree ("book_id");--> statement-breakpoint
CREATE INDEX "reservations_cadet_idx" ON "reservations" USING btree ("cadet_id");--> statement-breakpoint
CREATE INDEX "sessions_librarian_idx" ON "sessions" USING btree ("librarian_id");