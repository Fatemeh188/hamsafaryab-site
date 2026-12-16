/** اجرا هنگام بوت سرور: اگر پیکربندی ناامن باشد (مثلاً SMS ماک در production)، سرور بالا نمی‌آید. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("./lib/env");
    getEnv();
  }
}
