import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Only needed for the PostgreSQL web edition (`npx drizzle-kit push`).
// The offline edition creates its own embedded database automatically.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
