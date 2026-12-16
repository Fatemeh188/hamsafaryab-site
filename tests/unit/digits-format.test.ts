import test from "node:test";
import assert from "node:assert/strict";
import { toPersianDigits, toLatinDigits, parseIntegerInput } from "../../lib/i18n/digits";
import { formatNumber, formatToman, formatRating, formatPercent, formatPhoneDisplay } from "../../lib/i18n/format";
import { normalizeIranMobile } from "../../lib/i18n/phone";

test("toPersianDigits: لاتین و عربی-هندی → فارسی", () => {
  assert.equal(toPersianDigits("0123456789"), "۰۱۲۳۴۵۶۷۸۹");
  assert.equal(toPersianDigits("٠١٢٣٤٥٦٧٨٩"), "۰۱۲۳۴۵۶۷۸۹");
  assert.equal(toPersianDigits(1405), "۱۴۰۵");
  assert.equal(toPersianDigits("سفر ۳ نفر 3"), "سفر ۳ نفر ۳");
});

test("toLatinDigits: فارسی/عربی → لاتین و جداکننده‌ها", () => {
  assert.equal(toLatinDigits("۰۹۱۲۳۴۵۶۷۸۹"), "09123456789");
  assert.equal(toLatinDigits("٠٩١٢"), "0912");
  assert.equal(toLatinDigits("۱٬۰۵۰٬۰۰۰"), "1,050,000");
  assert.equal(toLatinDigits("۴٫۸"), "4.8");
});

test("parseIntegerInput", () => {
  assert.equal(parseIntegerInput("۱٬۰۵۰٬۰۰۰"), 1050000);
  assert.equal(parseIntegerInput(" 100,000 "), 100000);
  assert.equal(parseIntegerInput("۱۰۰ ۰۰۰"), 100000);
  assert.equal(parseIntegerInput("-5"), null);
  assert.equal(parseIntegerInput("12.5"), null);
  assert.equal(parseIntegerInput("abc"), null);
  assert.equal(parseIntegerInput(""), null);
  assert.equal(parseIntegerInput("9".repeat(20)), null);
});

test("formatNumber/formatToman: ارقام فارسی و هزارگان", () => {
  assert.equal(formatNumber(1050000), "۱٬۰۵۰٬۰۰۰");
  assert.equal(formatNumber(0), "۰");
  assert.equal(formatNumber(999), "۹۹۹");
  assert.equal(formatNumber(1000), "۱٬۰۰۰");
  assert.equal(formatNumber(-2500), "−۲٬۵۰۰");
  assert.equal(formatToman(100000), "۱۰۰٬۰۰۰ تومان");
  assert.throws(() => formatToman(1.5), RangeError);
});

test("formatNumber: اعشار و مقادیر غیرمتناهی", () => {
  assert.equal(formatNumber(4.8, { maxFractionDigits: 1, group: false }), "۴٫۸");
  assert.equal(formatNumber(4.0, { maxFractionDigits: 1 }), "۴");
  assert.equal(formatNumber(NaN), "—");
  assert.equal(formatRating(4.84), "۴٫۸");
  assert.equal(formatPercent(40), "۴۰٪");
});

test("هیچ رقم لاتین در خروجی قالب‌بندی نیست", () => {
  const samples = [
    formatNumber(1234567.89, { maxFractionDigits: 2 }),
    formatToman(5000),
    formatRating(4.5),
    formatPercent(12),
    formatPhoneDisplay("+989123456789"),
  ];
  for (const s of samples) assert.equal(/[0-9]/.test(s), false, s);
});

test("formatPhoneDisplay", () => {
  assert.equal(formatPhoneDisplay("+989123456789"), "۰۹۱۲ ۳۴۵ ۶۷۸۹");
  assert.equal(formatPhoneDisplay("09123456789"), "۰۹۱۲ ۳۴۵ ۶۷۸۹");
  assert.equal(formatPhoneDisplay("9123456789"), "۰۹۱۲ ۳۴۵ ۶۷۸۹");
});

test("normalizeIranMobile: فرمت‌های پذیرفته‌شده", () => {
  const ok = [
    "09123456789",
    "9123456789",
    "+989123456789",
    "989123456789",
    "00989123456789",
    "۰۹۱۲۳۴۵۶۷۸۹",
    "٠٩١٢٣٤٥٦٧٨٩",
    "0912 345 6789",
    "0912-345-6789",
    "(0912) 345.6789",
    "+98 912 345 6789",
  ];
  for (const s of ok) assert.equal(normalizeIranMobile(s), "+989123456789", s);
});

test("normalizeIranMobile: رد شماره‌های نامعتبر", () => {
  const bad = [
    "",
    "02112345678", // ثابت
    "0812345678",
    "091234567", // کوتاه
    "091234567890", // بلند
    "+14155552671", // بین‌المللی
    "+9891234567890",
    "abcdefghijk",
    "0912345678a",
    "8123456789",
  ];
  for (const s of bad) assert.equal(normalizeIranMobile(s), null, s);
});
