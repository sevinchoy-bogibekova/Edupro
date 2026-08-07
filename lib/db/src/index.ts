import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error("[DB] DATABASE_URL muhit o'zgaruvchisi topilmadi. Replit Secrets yoki .env faylini tekshiring.");
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const client = pool as any;
export const db = drizzle(pool, { schema });

console.log("[DB] PostgreSQL ulanish o'rnatildi.");

export * from "./schema";
