/**
 * سخت‌سازی دیتابیس پس از مایگریشن (idempotent):
 *   npm run db:harden
 * ممیزی را append-only می‌کند (تریگر). نیازمند جدول admin_audit_logs (db:migrate).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL تنظیم نشده است");
  const sql = readFileSync(join(process.cwd(), "scripts", "sql", "audit-immutable.sql"), "utf8");
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(sql);
    console.log("ممیزی append-only شد.");
  } finally {
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error("خطا:", e instanceof Error ? e.message : "نامشخص");
  process.exit(1);
});
