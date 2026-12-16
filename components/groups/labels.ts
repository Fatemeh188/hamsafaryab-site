export const GROUP_STATUS: Record<string, { label: string; tone: "info" | "success" | "warning" | "danger" | "neutral" }> = {
  open: { label: "باز", tone: "success" },
  ready: { label: "آماده‌ی سفارش", tone: "info" },
  ordered: { label: "تاکسی سفارش داده شد", tone: "info" },
  completed: { label: "پایان‌یافته", tone: "neutral" },
  cancelled: { label: "لغوشده", tone: "danger" },
};
export const GROUP_DISCLAIMER = "همسفریاب تاکسی سفارش نمی‌دهد و پولی جابه‌جا نمی‌کند. سازنده‌ی گروه تاکسی را از اپ خودتان سفارش می‌دهد و هزینه را بین اعضا تقسیم می‌کنید؛ مبلغ سهم هر نفر فقط نمایشی است.";
