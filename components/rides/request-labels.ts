// بدون "use client": هم صفحه‌های سروری و هم کامپوننت‌های کلاینتی می‌توانند این ثابت‌ها را بخوانند
const REQ_LABELS: Record<string, string> = { pending: "در انتظار تأیید", accepted: "تأیید شده", rejected: "رد شده", withdrawn: "منصرف شده", cancelled: "لغو شده", expired: "منقضی شده" };
const REQ_TONE: Record<string, "info" | "success" | "danger" | "neutral" | "warning"> = { pending: "info", accepted: "success", rejected: "danger", withdrawn: "neutral", cancelled: "neutral", expired: "neutral" };
export const reqLabel = (s: string) => REQ_LABELS[s] ?? s;
export const reqTone = (s: string) => REQ_TONE[s] ?? "neutral";
