import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "../../lib/env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __hsPool?: Pool; __hsDb?: Db };

/**
 * اتصال Postgres (pooler). در محیط serverless تعداد اتصال کم نگه داشته می‌شود؛
 * در توسعه، pool بین hot-reloadها اشتراکی است.
 * همه‌ی تراکنش‌ها با `db.transaction(...)` و قفل ردیفی (FOR UPDATE) انجام می‌شود.
 */
export function getDb(): Db {
  if (globalForDb.__hsDb) return globalForDb.__hsDb;
  const env = getEnv();
  if (!env.databaseUrl) throw new Error("DATABASE_URL تنظیم نشده است");
  const pool = new Pool({
    connectionString: env.databaseUrl,
    max: env.appEnv === "local" || env.appEnv === "test" ? 10 : 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 10_000,
  });
  pool.on("error", () => {
    /* خطای اتصال idle نباید فرایند را بکُشد؛ درخواست بعدی دوباره تلاش می‌کند */
  });
  globalForDb.__hsPool = pool;
  globalForDb.__hsDb = drizzle(pool, { schema });
  return globalForDb.__hsDb;
}

/** بررسی آمادگی دیتابیس (SELECT 1) */
export async function checkDb(): Promise<boolean> {
  const db = getDb();
  await db.execute("select 1");
  return true;
}

export { schema };
