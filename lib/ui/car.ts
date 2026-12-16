/** نگاشت نام رنگ فارسی خودرو به رنگ بدنه‌ی تصویرسازی (منطق خالص، بدون React) */
const COLOR_RULES: Array<[RegExp, string]> = [
  [/سفید/, "#f4f5f7"],
  [/مشکی|سیاه/, "#252a35"],
  [/نقره/, "#c5cad3"],
  [/خاکستری|طوسی/, "#8b919d"],
  [/سرمه/, "#1f3a6e"],
  [/آبی/, "#2f6fd6"],
  [/قرمز|سرخ|آلبالویی|زرشکی/, "#c0392b"],
  [/سبز/, "#2e8b57"],
  [/زرد/, "#f2c230"],
  [/نارنج/, "#e8892b"],
  [/قهوه|شکلاتی/, "#7a5230"],
  [/بژ|کرم/, "#d8c3a0"],
  [/طلایی|طلا/, "#c9a13b"],
  [/بنفش/, "#6b4fa1"],
  [/صورتی/, "#e58fb0"],
];
export const FALLBACK_CAR_COLOR = "#9aa4b2";

/** نام رنگ فارسی (با املای‌های عربی/نیم‌فاصله) → رنگ بدنه؛ ناشناخته ⇒ خاکستری ملایم */
export function carColorHex(name: string): string {
  const n = name.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[‌\s]+/g, "");
  for (const [re, hex] of COLOR_RULES) if (re.test(n)) return hex;
  return FALLBACK_CAR_COLOR;
}

