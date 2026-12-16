/**
 * نصب افزونه‌های لازم Postgres (PostGIS برای جستجوی مکانی، pgcrypto). یک‌بار پیش از migrate اجرا شود:
 *   npm run db:extensions
 * دسترسی ساخت extension لازم است (در Neon/Supabase از پنل یا کاربر ادمین).
 */
import { Pool } from "pg";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL تنظیم نشده است");
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis");
    await pool.query("CREATE EXTENSION IF NOT EXISTS pgcrypto");
    console.log("افزونه‌ها آماده‌اند: postgis، pgcrypto");
  } finally {
    await pool.end();
  }
}

main().catch((e: unknown) => {
  console.error("خطا:", e instanceof Error ? e.message : "نامشخص");
  process.exit(1);
});
