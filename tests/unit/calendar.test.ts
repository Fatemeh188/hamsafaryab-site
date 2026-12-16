import test from "node:test";
import assert from "node:assert/strict";
import {
  gregorianToJalali,
  jalaliToGregorian,
  isJalaliLeapYear,
  jalaliMonthLength,
  isValidJalaliDate,
  jalaliWeekday,
} from "../../lib/calendar/jalali";
import {
  formatJalaliDate,
  formatJalaliDateTime,
  formatRelativeDay,
  formatTime,
  instantToJalaliLocal,
  jalaliLocalToInstant,
  parseJalaliDate,
  parseTime,
} from "../../lib/calendar/format";
import { instantToZonedParts, zonedPartsToInstant } from "../../lib/calendar/zone";

test("تاریخ‌های مرجع جلالی ↔ میلادی", () => {
  assert.deepEqual(gregorianToJalali(2026, 11, 8), { jy: 1405, jm: 8, jd: 17 });
  assert.deepEqual(gregorianToJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(gregorianToJalali(2025, 3, 20), { jy: 1403, jm: 12, jd: 30 }); // ۱۴۰۳ کبیسه
  assert.deepEqual(gregorianToJalali(2024, 3, 20), { jy: 1403, jm: 1, jd: 1 });
  assert.deepEqual(gregorianToJalali(1979, 2, 11), { jy: 1357, jm: 11, jd: 22 });
  assert.deepEqual(jalaliToGregorian(1405, 8, 25), { gy: 2026, gm: 11, gd: 16 });
  assert.deepEqual(jalaliToGregorian(1400, 1, 1), { gy: 2021, gm: 3, gd: 21 });
});

test("سال‌های کبیسه شناخته‌شده", () => {
  for (const y of [1399, 1403, 1408, 1412]) assert.equal(isJalaliLeapYear(y), true, String(y));
  for (const y of [1400, 1401, 1402, 1404, 1405, 1406, 1407]) assert.equal(isJalaliLeapYear(y), false, String(y));
});

test("طول ماه‌ها و ۳۰ اسفند", () => {
  assert.equal(jalaliMonthLength(1405, 1), 31);
  assert.equal(jalaliMonthLength(1405, 6), 31);
  assert.equal(jalaliMonthLength(1405, 7), 30);
  assert.equal(jalaliMonthLength(1405, 11), 30);
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.equal(jalaliMonthLength(1404, 12), 29);
  assert.equal(isValidJalaliDate(1403, 12, 30), true);
  assert.equal(isValidJalaliDate(1404, 12, 30), false);
  assert.equal(isValidJalaliDate(1405, 7, 31), false);
  assert.equal(isValidJalaliDate(1405, 6, 31), true);
  assert.equal(isValidJalaliDate(1405, 13, 1), false);
  assert.equal(isValidJalaliDate(1405, 0, 1), false);
  assert.equal(isValidJalaliDate(1405.5, 1, 1), false);
  assert.throws(() => jalaliToGregorian(1404, 12, 30), RangeError);
});

test("روز هفته: ۱۴۰۵/۰۸/۱۷ یکشنبه است (۸ نوامبر ۲۰۲۶)", () => {
  assert.equal(jalaliWeekday(1405, 8, 17), 1); // ۰=شنبه → ۱=یکشنبه
  assert.equal(jalaliWeekday(1405, 8, 16), 0); // شنبه
});

test("رفت‌وبرگشت کامل برای هر روز ۱۳۰۰ تا ۱۵۰۰", () => {
  let count = 0;
  for (let jy = 1300; jy <= 1500; jy++) {
    for (let jm = 1; jm <= 12; jm++) {
      const len = jalaliMonthLength(jy, jm);
      for (let jd = 1; jd <= len; jd++) {
        const g = jalaliToGregorian(jy, jm, jd);
        const back = gregorianToJalali(g.gy, g.gm, g.gd);
        assert.deepEqual(back, { jy, jm, jd });
        count++;
      }
    }
  }
  assert.ok(count > 73000);
});

test("روزهای متوالی: هر روز دقیقاً یک روز بعد از روز قبل است", () => {
  let prev = Date.UTC(1400, 2, 21) / 86400000; // ۱۴۰۰/۰۱/۰۱
  for (let jy = 1400; jy <= 1450; jy++) {
    for (let jm = 1; jm <= 12; jm++) {
      for (let jd = 1; jd <= jalaliMonthLength(jy, jm); jd++) {
        const g = jalaliToGregorian(jy, jm, jd);
        const day = Date.UTC(g.gy, g.gm - 1, g.gd) / 86400000;
        if (!(jy === 1400 && jm === 1 && jd === 1)) assert.equal(day - prev, 1, `${jy}/${jm}/${jd}`);
        prev = day;
      }
    }
  }
});

test("تطبیق با ICU (Intl persian) برای هر روز ۱۳۸۰ تا ۱۴۲۰", { skip: !hasPersianIntl() }, () => {
  const fmt = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const start = Date.UTC(2001, 2, 21); // حدود ۱۳۸۰/۰۱/۰۱
  const end = Date.UTC(2042, 2, 21);
  const mismatches: string[] = [];
  for (let t = start; t < end; t += 86400000) {
    const d = new Date(t);
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, p.value]));
    const icu = { jy: Number(parts.year), jm: Number(parts.month), jd: Number(parts.day) };
    const mine = gregorianToJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    if (icu.jy !== mine.jy || icu.jm !== mine.jm || icu.jd !== mine.jd) {
      mismatches.push(`${d.toISOString().slice(0, 10)} icu=${icu.jy}/${icu.jm}/${icu.jd} mine=${mine.jy}/${mine.jm}/${mine.jd}`);
      if (mismatches.length > 5) break;
    }
  }
  assert.deepEqual(mismatches, []);
});

function hasPersianIntl(): boolean {
  try {
    const p = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { timeZone: "UTC", year: "numeric" }).formatToParts(
      new Date(Date.UTC(2026, 10, 8)),
    );
    return p.some((x) => x.type === "year" && x.value === "1405");
  } catch {
    return false;
  }
}

test("زمان تهران: ۱۴۰۵/۰۸/۱۷ ساعت ۱۲:۰۰ = ۰۸:۳۰ UTC", () => {
  const i = jalaliLocalToInstant(1405, 8, 17, 12, 0);
  assert.equal(i?.toISOString(), "2026-11-08T08:30:00.000Z");
});

test("رفت‌وبرگشت لحظه ↔ جلالی-تهران", () => {
  const i = jalaliLocalToInstant(1405, 8, 25, 18, 30) as Date;
  assert.equal(i.toISOString(), "2026-11-16T15:00:00.000Z");
  assert.deepEqual(instantToJalaliLocal(i), { jy: 1405, jm: 8, jd: 25, hh: 18, mm: 30 });
});

test("مرز نیمه‌شب: ۰۰:۱۰ تهران، روز قبل در UTC", () => {
  const i = jalaliLocalToInstant(1405, 1, 1, 0, 10) as Date;
  assert.equal(i.toISOString(), "2026-03-20T20:40:00.000Z");
  assert.deepEqual(instantToJalaliLocal(i), { jy: 1405, jm: 1, jd: 1, hh: 0, mm: 10 });
});

test("ورودی نامعتبر → null", () => {
  assert.equal(jalaliLocalToInstant(1404, 12, 30, 10, 0), null);
  assert.equal(jalaliLocalToInstant(1405, 8, 17, 24, 0), null);
  assert.equal(jalaliLocalToInstant(1405, 8, 17, 10, 60), null);
  assert.equal(jalaliLocalToInstant(1405, 13, 1, 10, 0), null);
});

test("DST تاریخی ایران (قبل از ۱۴۰۱) درست محاسبه می‌شود؛ بعد از آن ثابت است", () => {
  // تابستان ۱۴۰۰ (۲۰۲۱): UTC+04:30
  const summer2021 = zonedPartsToInstant({ year: 2021, month: 7, day: 1, hour: 12, minute: 0 }) as Date;
  assert.equal(summer2021.toISOString(), "2021-07-01T07:30:00.000Z");
  // تابستان ۱۴۰۵ (۲۰۲۶): UTC+03:30
  const summer2026 = zonedPartsToInstant({ year: 2026, month: 7, day: 1, hour: 12, minute: 0 }) as Date;
  assert.equal(summer2026.toISOString(), "2026-07-01T08:30:00.000Z");
  const p = instantToZonedParts(summer2026);
  assert.equal(p.hour, 12);
});

test("parseJalaliDate", () => {
  assert.deepEqual(parseJalaliDate("۱۴۰۵/۰۸/۲۵"), { jy: 1405, jm: 8, jd: 25 });
  assert.deepEqual(parseJalaliDate("1405-8-5"), { jy: 1405, jm: 8, jd: 5 });
  assert.deepEqual(parseJalaliDate("۱۴۰۵.۱.۱"), { jy: 1405, jm: 1, jd: 1 });
  assert.equal(parseJalaliDate("۱۴۰۴/۱۲/۳۰"), null); // غیرکبیسه
  assert.deepEqual(parseJalaliDate("۱۴۰۳/۱۲/۳۰"), { jy: 1403, jm: 12, jd: 30 });
  assert.equal(parseJalaliDate("۱۴۰۵/۰۷/۳۱"), null);
  assert.equal(parseJalaliDate("2026/11/08x"), null);
  assert.equal(parseJalaliDate(""), null);
});

test("parseTime", () => {
  assert.deepEqual(parseTime("۱۸:۳۰"), { hh: 18, mm: 30 });
  assert.deepEqual(parseTime("8:05"), { hh: 8, mm: 5 });
  assert.equal(parseTime("24:00"), null);
  assert.equal(parseTime("12:60"), null);
  assert.equal(parseTime("1230"), null);
});

test("قالب‌بندی نمایش: فقط ارقام فارسی", () => {
  assert.equal(formatJalaliDate({ jy: 1405, jm: 8, jd: 5 }), "۱۴۰۵/۰۸/۰۵");
  assert.equal(formatJalaliDate({ jy: 1405, jm: 8, jd: 17 }, "long"), "۱۷ آبان ۱۴۰۵");
  assert.equal(formatJalaliDate({ jy: 1405, jm: 8, jd: 17 }, "weekday-long"), "یکشنبه ۱۷ آبان ۱۴۰۵");
  assert.equal(formatTime(8, 5), "۰۸:۰۵");
  const s = formatJalaliDateTime(new Date("2026-11-16T15:00:00Z"));
  assert.equal(s, "۲۵ آبان ۱۴۰۵، ساعت ۱۸:۳۰");
  assert.equal(/[0-9]/.test(s), false);
});

test("formatRelativeDay بر مبنای روز تقویمی تهران", () => {
  const now = new Date("2026-11-08T08:30:00Z"); // ۱۲:۰۰ تهران
  assert.equal(formatRelativeDay(new Date("2026-11-08T20:00:00Z"), now), "امروز"); // ۲۳:۳۰ تهران
  assert.equal(formatRelativeDay(new Date("2026-11-08T21:00:00Z"), now), "فردا"); // ۰۰:۳۰ فردا در تهران
  assert.equal(formatRelativeDay(new Date("2026-11-07T10:00:00Z"), now), "دیروز");
  assert.equal(formatRelativeDay(new Date("2026-11-16T15:00:00Z"), now), "۲۵ آبان ۱۴۰۵");
});

import { isoDateToJalali, jalaliToIsoDate, todayJalali } from "../../lib/calendar/format";

test("ISO میلادی ↔ جلالی و امروزِ تهران", () => {
  assert.equal(jalaliToIsoDate({ jy: 1405, jm: 8, jd: 25 }), "2026-11-16");
  assert.deepEqual(isoDateToJalali("2026-11-16"), { jy: 1405, jm: 8, jd: 25 });
  assert.equal(isoDateToJalali("2026-02-30"), null);
  assert.equal(isoDateToJalali("26-11-16"), null);
  // ۲۰:۳۰ UTC در ۸ نوامبر = ۰۰:۰۰ تهران ۹ نوامبر → ۱۴۰۵/۰۸/۱۸
  assert.deepEqual(todayJalali(new Date("2026-11-08T20:30:00Z")), { jy: 1405, jm: 8, jd: 18 });
  assert.deepEqual(todayJalali(new Date("2026-11-08T20:29:00Z")), { jy: 1405, jm: 8, jd: 17 });
});
