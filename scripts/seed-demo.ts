/**
 * داده‌ی نمونه برای تست محلی (فقط local). همه‌چیز الکی است.
 *   npm run demo                      ← ۳ راننده‌ی تأییدشده با خودرو و چند سفر آینده
 *   npm run demo -- approve 0912...   ← پروفایل (تکمیل‌شده) این شماره را «تأییدشده» می‌کند
 *   npm run demo -- mine 0912...      ← برای حساب خودتان یک خودرو و دو سفر آینده می‌سازد
 *   npm run demo -- rich              ← سایت را «پر» می‌کند: ۶ راننده + ۶ مسافر، خودروهای رنگارنگ، سفرهای آینده،
 *                                        و سفرهای گذشته‌ی پایان‌یافته با نظرهای نمونه (⚠️ فقط داده‌ی نمایشی، فقط محلی)
 */
import { getContainer } from "../server/container";
import { rideScope } from "../lib/geo/cities";
import { phoneHashOf } from "../server/auth/otp";
import { encryptField } from "../server/crypto";
import { normalizeIranMobile } from "../lib/i18n/phone";
import { uuidv7 } from "../server/lib/uuid7";
import { updateMe } from "../server/users/profile";
import { createVehicle, listVehicles } from "../server/vehicles/service";
import { createRide } from "../server/rides/service";

import type { Container } from "../server/auth/context";
import type { RideRecord, ReviewRecord } from "../server/auth/ports";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function main() {
  const c = await getContainer();
  if (c.env.appEnv !== "local") throw new Error("فقط در APP_ENV=local");

  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "approve") {
    const n = arg ? normalizeIranMobile(arg) : null;
    if (!n) throw new Error("شماره‌ی معتبر بدهید");
    const u = await c.store.findUserByPhoneHash(phoneHashOf(c, n));
    if (!u) throw new Error("کاربری با این شماره نیست؛ اول وارد سایت شوید");
    if (!(await c.store.getProfile(u.id))) throw new Error("اول پروفایل (نام، دانشگاه، شماره دانشجویی) را در سایت تکمیل کنید");
    await c.store.setProfileVerification(u.id, "approved", c.now());
    console.log("حساب شما تأییدشده شد.");
    process.exit(0);
  }

  if (cmd === "mine") {
    const n = arg ? normalizeIranMobile(arg) : null;
    if (!n) throw new Error("شماره‌ی معتبر بدهید");
    const u = await c.store.findUserByPhoneHash(phoneHashOf(c, n));
    if (!u) throw new Error("کاربری با این شماره نیست؛ اول وارد سایت شوید");
    const prof = await c.store.getProfile(u.id);
    if (!prof) throw new Error("اول پروفایل را در سایت تکمیل کنید");
    if (prof.verificationState !== "approved") await c.store.setProfileVerification(u.id, "approved", c.now());
    let v = (await listVehicles(c, u.id))[0];
    if (!v) {
      const r = await createVehicle(c, u.id, { makeModel: "پژو ۲۰۶", year: "۱۳۹۸", color: "سفید", plate: "۴۵ ه ۶۷۸ - ۹۰", seatCapacity: 4, category: "economy" });
      if (!r.ok) throw new Error("ساخت خودرو ناموفق: " + JSON.stringify(r));
      v = r.vehicle;
      console.log("خودرو ساخته شد.");
    }
    for (const [o, t, off, time, fare] of [["دانشگاه سمنان", "تهران", 1, "09:00", 150000], ["تهران", "دانشگاه سمنان", 3, "16:00", 150000]] as const) {
      const r = await createRide(c, u, { vehicleId: v.id, originLabel: o, destLabel: t, date: day(off), time, seats: 2, fareToman: fare, notes: "سفر نمونه" });
      console.log(r.ok ? `سفر: ${o} ← ${t}` : `سفر ناموفق (${o}): ${JSON.stringify(r)}`);
    }
    process.exit(0);
  }

  if (cmd === "rich") {
    await seedRich(c);
    process.exit(0);
  }

  const unis = await c.store.listUniversities(undefined, 5);
  if (!unis[0]) throw new Error("اول npm run db:seed را بزنید");
  const demo = [
    { phone: "09190000001", name: "رضا کریمی", num: "40011111", car: "پژو ۲۰۶", plate: "۱۲ ب ۳۴۵ - ۶۷", rides: [["دانشگاه تهران", "میدان آزادی، تهران", 1, "08:00", 40000], ["دانشگاه تهران", "اصفهان", 2, "07:30", 350000], ["دانشگاه تهران", "مشهد", 4, "06:00", 600000]] },
    { phone: "09190000002", name: "مریم صادقی", num: "40022222", car: "سمند", plate: "۲۳ ج ۴۵۶ - ۷۸", rides: [["دانشگاه شیراز", "تهران", 3, "08:00", 450000], ["میدان ولیعصر، شیراز", "دانشگاه شیراز", 3, "07:30", 30000, "we"]] },
    { phone: "09190000003", name: "امیر حسینی", num: "40033333", car: "تیبا", plate: "۳۴ د ۵۶۷ - ۸۹", rides: [["دانشگاه تبریز", "ایستگاه راه‌آهن، تبریز", 2, "08:15", 30000], ["دانشگاه تبریز", "تهران", 5, "09:30", 400000], ["دانشگاه تبریز", "زنجان", 2, "14:00", 120000]] },
  ] as const;

  for (const d of demo) {
    const n = normalizeIranMobile(d.phone)!;
    const hash = phoneHashOf(c, n);
    let u = await c.store.findUserByPhoneHash(hash);
    if (!u) u = await c.store.createUser({ id: uuidv7(), phoneHash: hash, phoneEnc: encryptField(n, c.secrets.fieldKey), role: "student", status: "active", displayName: null, suspendedUntil: null });
    const me = await updateMe(c, u.id, { displayName: d.name, universityId: unis[0].id, fieldOfStudy: "مهندسی کامپیوتر", studentNumber: d.num });
    if (!me.ok) { console.log("پروفایل", d.name, "ناموفق:", JSON.stringify(me)); continue; }
    await c.store.setProfileVerification(u.id, "approved", c.now());
    let v = (await listVehicles(c, u.id))[0];
    if (!v) {
      const r = await createVehicle(c, u.id, { makeModel: d.car, year: "۱۳۹۸", color: "سفید", plate: d.plate, seatCapacity: 4, category: "economy" });
      if (!r.ok) { console.log("خودرو", d.name, "ناموفق:", JSON.stringify(r)); continue; }
      v = r.vehicle;
    }
    const fresh = (await c.store.findUserByPhoneHash(hash))!;
    for (const [o, t, off, time, fare] of d.rides) {
      const r = await createRide(c, fresh, { vehicleId: v.id, originLabel: o, destLabel: t, date: day(off), time, seats: 3, fareToman: fare, notes: "سفر نمونه" });
      console.log(r.ok ? `سفر: ${o} ← ${t}` : `سفر ناموفق (${o}): ${JSON.stringify(r)}`);
    }
  }
  console.log("تمام شد. داده‌ی نمونه آماده است.");
  process.exit(0);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });


// ───────────────────────── «rich»: داده‌ی نمایشی کامل (فقط local) ─────────────────────────
type Cat = "sedan" | "economy" | "luxury";
const DRIVERS: Array<{ phone: string; name: string; car: string; color: string; cat: Cat; plate: string; uni?: string; routes: Array<[string, string, number, string, number, string?]> }> = [
  { phone: "09190000001", name: "رضا کریمی", car: "پژو ۲۰۶", color: "سفید", cat: "economy", plate: "۱۲ ب ۳۴۵ - ۶۷", routes: [["دانشگاه تهران", "اصفهان", 2, "07:30", 350000], ["اصفهان", "دانشگاه تهران", 4, "17:00", 350000]] },
  { phone: "09190000002", name: "مریم صادقی", car: "سمند", color: "نقره‌ای", cat: "sedan", plate: "۲۳ ج ۴۵۶ - ۷۸", routes: [["دانشگاه شیراز", "میدان ولیعصر، شیراز", 1, "07:45", 35000], ["دانشگاه شیراز", "تهران", 3, "08:00", 450000], ["تهران", "شیراز", 6, "06:30", 450000]] },
  { phone: "09190000003", name: "امیر حسینی", car: "تیبا", color: "قرمز", cat: "economy", plate: "۳۴ د ۵۶۷ - ۸۹", routes: [["دانشگاه تبریز", "تهران", 5, "09:30", 400000], ["دانشگاه تبریز", "زنجان", 2, "14:00", 120000]] },
  { phone: "09190000004", name: "نگار رحیمی", car: "هایما اس ۷", color: "مشکی", cat: "luxury", plate: "۴۵ ه ۶۷۸ - ۹۰", routes: [["دانشگاه فردوسی، مشهد", "حرم مطهر، مشهد", 1, "09:00", 45000], ["تهران", "مشهد", 3, "06:00", 650000], ["مشهد", "تهران", 7, "18:00", 650000]] },
  { phone: "09190000005", name: "پویا موسوی", car: "دنا پلاس", color: "آبی", cat: "sedan", plate: "۵۶ و ۷۸۹ - ۱۰", routes: [["دانشگاه گیلان، رشت", "تهران", 4, "07:00", 300000], ["تهران", "رشت", 5, "15:30", 300000]] },
  { phone: "09190000006", name: "الهام اکبری", car: "ساینا", color: "سبز", cat: "economy", plate: "۶۷ ز ۸۹۰ - ۲۱", routes: [["دانشگاه یزد", "اصفهان", 3, "10:00", 220000], ["تهران", "یزد", 6, "05:30", 520000]] },
  // دانشگاه سمنان: نقطه‌های واقعی (خوابگاه‌ها، میدان مشاهیر، پاساژ ققنوس، راه‌آهن)، رفت و برگشت، داخل‌شهری و بین‌شهری
  { phone: "09190000007", name: "محمد جلالی", car: "پژو پارس", color: "نقره‌ای", cat: "economy", plate: "۱۸ ص ۴۱۲ - ۶۳", uni: "دانشگاه سمنان", routes: [
    ["خوابگاه فرزانگان، سمنان", "میدان مشاهیر، سمنان", 1, "07:30", 25000],
    ["میدان مشاهیر، سمنان", "خوابگاه فرزانگان، سمنان", 1, "17:00", 25000],
    ["سردر اصلی دانشگاه، سمنان", "ایستگاه راه‌آهن، سمنان", 2, "06:15", 30000],
    ["ایستگاه راه‌آهن، سمنان", "سردر اصلی دانشگاه، سمنان", 2, "20:30", 30000],
    ["دانشگاه سمنان", "تهران", 3, "08:00", 200000],
    ["تهران", "دانشگاه سمنان", 5, "15:00", 200000], ["پاساژ ققنوس، سمنان", "خوابگاه فرهیختگان، سمنان", 3, "22:00", 20000, "e"]] },
  { phone: "09190000008", name: "فاطمه نظری", car: "دنا", color: "سفید", cat: "sedan", plate: "۲۷ ن ۵۳۹ - ۶۳", uni: "دانشگاه سمنان", routes: [
    ["خوابگاه فرهیختگان، سمنان", "پاساژ ققنوس، سمنان", 2, "18:00", 25000],
    ["پاساژ ققنوس، سمنان", "خوابگاه فرهیختگان، سمنان", 2, "21:00", 25000],
    ["دانشگاه سمنان", "قم", 4, "09:00", 250000],
    ["قم", "خوابگاه فرزانگان، سمنان", 6, "14:00", 250000],
    ["دانشگاه سمنان", "مشهد", 7, "05:30", 500000],
    ["مشهد", "دانشگاه سمنان", 9, "16:00", 500000], ["خوابگاه فرزانگان، سمنان", "ایستگاه راه‌آهن، سمنان", 3, "06:45", 30000, "we"], ["دانشگاه سمنان", "تهران", 8, "07:00", 190000, "w"]] },
];
const PASSENGERS = [
  { phone: "09190000011", name: "سارا امینی" },
  { phone: "09190000012", name: "نیلوفر فرهادی" },
  { phone: "09190000013", name: "کیان مرادی" },
  { phone: "09190000014", name: "ترانه شریفی" },
  { phone: "09190000015", name: "آرش نوری" },
  { phone: "09190000016", name: "هلیا قاسمی" },
];
// امتیاز و متن نظرهای نمونه: راننده‌ی ۱ تا ۴ هرکدام ۵ نظر (میانگین دیده می‌شود)، راننده‌ی ۵ دو نظر، راننده‌ی ۶ بدون نظر، راننده‌ی ۷ و ۸ (سمنان) چند نظر
const REVIEW_PLAN: number[][] = [[5, 5, 4, 5, 5], [5, 4, 5, 4, 5], [4, 5, 3, 5, 4], [5, 5, 5, 4, 5], [5, 4], [], [5, 5, 4, 5], [5, 4, 5]];
const COMMENTS: Record<number, string[]> = {
  5: ["سفر عالی بود، دقیق سر ساعت حرکت کرد", "رانندگی آرام و محترمانه، ماشین تمیز", "خیلی راحت هماهنگ شد و مسیر خوب بود", "پیشنهاد می‌کنم، همسفر خوش‌برخورد و مطمئن", "ممنون، بدون هیچ دردسری رسیدیم"],
  4: ["سفر خوب بود، فقط چند دقیقه دیر حرکت کردیم", "ماشین راحت بود و مسیر بدون مشکل", "کلاً راضی بودم"],
  3: ["سفر معمولی بود، کمی تأخیر داشتیم"],
};

const FEMALE = new Set(["مریم صادقی", "نگار رحیمی", "الهام اکبری", "فاطمه نظری", "سارا امینی", "نیلوفر فرهادی", "ترانه شریفی", "هلیا قاسمی"]);
/** کد ملی ساختگی اما با رقم کنترل معتبر (فقط برای داده‌ی نمایشی local) */
function demoNationalId(seed: string): string {
  const base = String(Number(seed.replace(/\D/g, "")) % 1_000_000_000).padStart(9, "0");
  const sum = base.split("").reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = sum % 11;
  return base + String(r < 2 ? r : 11 - r);
}

async function ensureDemoUser(c: Container, phone: string, name: string, num: string, uniId: string) {
  const n = normalizeIranMobile(phone)!;
  const hash = phoneHashOf(c, n);
  let u = await c.store.findUserByPhoneHash(hash);
  if (!u) u = await c.store.createUser({ id: uuidv7(), phoneHash: hash, phoneEnc: encryptField(n, c.secrets.fieldKey), role: "student", status: "active", displayName: null, suspendedUntil: null });
  const me = await updateMe(c, u.id, { displayName: name, universityId: uniId, fieldOfStudy: "مهندسی کامپیوتر", studentNumber: num, nationalId: demoNationalId(`77${num}`), gender: FEMALE.has(name) ? "female" : "male" });
  if (!me.ok) throw new Error(`پروفایل ${name} ناموفق: ${JSON.stringify(me)}`);
  await c.store.setProfileVerification(u.id, "approved", c.now());
  return (await c.store.findUserByPhoneHash(hash))!;
}

async function seedRich(c: Container) {
  const unis = await c.store.listUniversities(undefined, 40);
  if (!unis[0]) throw new Error("اول npm run db:seed را بزنید");
  const uni = (i: number) => unis[i % unis.length]!.id;
  const now = c.now();

  const passengers = [];
  const semnan = unis.find((x) => x.nameFa === "دانشگاه سمنان")?.id;
  for (const [i, p] of PASSENGERS.entries()) passengers.push(await ensureDemoUser(c, p.phone, p.name, `4020${1000 + i}`, i === 0 && semnan ? semnan : uni(i + 3)));

  for (const [di, d] of DRIVERS.entries()) {
    const u = await ensureDemoUser(c, d.phone, d.name, `4010${1000 + di}`, d.uni ? (unis.find((x) => x.nameFa === d.uni)?.id ?? uni(di)) : uni(di));
    let v = (await listVehicles(c, u.id))[0];
    if (!v) {
      const r = await createVehicle(c, u.id, { makeModel: d.car, year: "۱۴۰۱", color: d.color, plate: d.plate, seatCapacity: 4, category: d.cat });
      if (!r.ok) { console.log(`خودرو ${d.name} ناموفق: ${JSON.stringify(r)}`); continue; }
      v = r.vehicle;
    }

    // سفرهای آینده (از طریق سرویس واقعی و همان قوانین)
    const existing = await c.store.listRidesByDriver(u.id, 200);
    {
      for (const [o, t, off, time, fare, flags] of d.routes) {
        if (existing.some((r) => r.status === "published" && r.originLabel === o && r.destLabel === t)) continue;
        const r = await createRide(c, u, { vehicleId: v.id, originLabel: o, destLabel: t, date: day(off), time, seats: 3, fareToman: fare, notes: "سفر نمونه", womenOnly: !!flags?.includes("w"), economy: !!flags?.includes("e") });
        if (!r.ok) console.log(`سفر ناموفق (${o}): ${JSON.stringify(r)}`);
      }
    }

    // سفرهای گذشته‌ی پایان‌یافته + نظر (فقط یک بار برای هر راننده)
    if (existing.some((r) => r.notes === "نمونه (گذشته)")) continue;
    const plan = REVIEW_PLAN[di] ?? [];
    for (const [ri, rating] of plan.entries()) {
      const when = new Date(now.getTime() - (3 + ri * 2 + di) * 86_400_000);
      const [o, t] = d.routes.filter(([a, b]) => rideScope(a, b) === "intercity")[ri % 2] ?? d.routes[0]!;
      const ride: RideRecord = {
        id: uuidv7(), driverId: u.id, vehicleId: v.id, originLabel: o, destLabel: t, pickupArea: null,
        departureAt: when, departureTz: "Asia/Tehran", seatsTotal: 3, seatsAvailable: 2, fareToman: d.routes[0]![4], notes: "نمونه (گذشته)", pickupDetails: null,
        status: "completed", cancelReason: null, completedAt: new Date(when.getTime() + 4 * 3_600_000), createdAt: new Date(when.getTime() - 5 * 86_400_000),
      };
      const out = await c.store.createRideChecked(ride, { minGapMs: 0, maxActive: 999, now });
      if (!out.ok) { console.log(`سفر گذشته ناموفق: ${out.code}`); continue; }
      const pool = COMMENTS[rating] ?? COMMENTS[5]!;
      const review: ReviewRecord = {
        id: uuidv7(), rideId: ride.id, reviewerId: passengers[(ri + di) % passengers.length]!.id, revieweeId: u.id,
        rating, comment: pool[(ri + di) % pool.length]!, status: "visible", createdAt: new Date(ride.completedAt!.getTime() + 3_600_000),
      };
      await c.store.createReview(review);
    }
    console.log(`راننده: ${d.name} (${plan.length} نظر)`);
  }
  console.log("تمام شد. سایت با داده‌ی نمایشی پر شد (۸ راننده، ۶ مسافر، سفر آینده و نظرهای نمونه).");
}
