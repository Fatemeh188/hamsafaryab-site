import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeKit, loginAs, seedUniversity, uniqueIp, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide } from "../../server/rides/service";
import { getRideDetail, setSaved } from "../../server/rides/public";
import { createRequest, decideRequest } from "../../server/requests/service";
import { createReview, getRating } from "../../server/reviews/service";
import { createReport } from "../../server/reports/service";
import { createGroup } from "../../server/groups/service";
import { sendMessage, conversationId } from "../../server/chat/service";
import { createShare } from "../../server/shares/service";
import { authenticate } from "../../server/auth/session";
import { requestOtpForUser } from "../../server/auth/otp";
import { getPublicDriverProfile } from "../../server/drivers/public";
import { activeTrips, buildDataExport, cancelDeletion, getDeletionStatus, processDueDeletions, purgeAccount, requestDeletion } from "../../server/account/service";
import { runCleanup } from "../../server/maintenance";
import { uuidv7 } from "../../server/lib/uuid7";
import { ACCOUNT_POLICY, DELETE_CONFIRM_PHRASE, normalizeConfirm } from "../../lib/account";
import { toPersianDigits } from "../../lib/i18n/digits";
import { FAQ, PRIVACY } from "../../lib/content/info";
import * as deletionRoute from "../../app/api/me/deletion/route";
import * as otpRoute from "../../app/api/me/deletion/otp/route";
import * as exportRoute from "../../app/api/me/export/route";

const ROOT = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");
const ORIGIN = "http://localhost:3000";
const DAY = 86_400_000;
const req = (url: string, method: string, o: { cookie?: string; body?: unknown; origin?: string } = {}) =>
  new Request(`${ORIGIN}${url}`, {
    method,
    headers: { origin: o.origin ?? ORIGIN, ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.body !== undefined ? { "content-type": "application/json" } : {}) },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
  });

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}
type Who = Awaited<ReturnType<typeof student>>;

async function otpCode(kit: TestKit, user: Who["user"]) {
  kit.clock.advance(61_000); // cooldown بین دو درخواست کد
  const r = await requestOtpForUser(kit.c, user, uniqueIp());
  assert.equal(r.status, "sent");
  return kit.sms.outbox[kit.sms.outbox.length - 1]!.code;
}
async function schedule(kit: TestKit, user: Who["user"], confirm: unknown = DELETE_CONFIRM_PHRASE) {
  const code = await otpCode(kit, user);
  return requestDeletion(kit.c, user, { code, confirm, ip: uniqueIp() });
}

/** راننده D، مسافر تأییدشده P1 (با پیام/ذخیره/لینک/گزارش/مدرک)، مسافر در انتظار P2، بیگانه O */
async function world() {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const D = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const P1 = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const P2 = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const O = await student(kit, uni, "09124440000", "مریم صادقی", "400000005");
  const v = await createVehicle(kit.c, D.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, D.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000, notes: "یادداشت خصوصی", pickupDetails: "جلوی در شرقی" });
  if (!r.ok) throw new Error("ride");
  const rideId = r.ride.id;
  const q1 = await createRequest(kit.c, P1.user, rideId, { message: "سلام، یک صندلی لازم دارم" });
  const q2 = await createRequest(kit.c, P2.user, rideId, { message: "منم می‌خوام" });
  if (!q1.ok || !q2.ok) throw new Error("req");
  assert.ok((await decideRequest(kit.c, D.user, q1.request.id, "accept")).ok);

  // داده‌های P1 که باید با حذف پاک شوند
  assert.ok((await sendMessage(kit.c, P1.user, conversationId("ride", rideId), { body: "سلام، ساعت ۸:۴۵ می‌رسم" })).ok);
  assert.ok((await sendMessage(kit.c, D.user, conversationId("ride", rideId), { body: "باشه" })).ok);
  await setSaved(kit.c, P1.user, rideId, true);
  const share = await createShare(kit.c, P1.user, rideId);
  assert.ok(share.ok);
  assert.ok((await createReport(kit.c, P1.user, { targetType: "ride", targetId: rideId, category: "spam", description: "این سفر مشکوک به اسپم است" })).ok);
  const subId = uuidv7();
  const docId = uuidv7();
  const key = `cards/${docId}.jpg`;
  await kit.storage.put(key, Buffer.from("x"), "image/jpeg");
  kit.store.submissions.set(subId, { id: subId, userId: P1.user.id, status: "approved", reviewerId: null, decisionReason: "تأیید", submittedAt: kit.clock.now, reviewedAt: kit.clock.now });
  kit.store.documents.set(docId, { id: docId, submissionId: subId, kind: "student_card", storageKey: key, mime: "image/jpeg", size: 1, sha256: "a".repeat(64), purgeAfter: null, createdAt: kit.clock.now });
  return { kit, uni, D, P1, P2, O, rideId, key, q1: q1.request.id, q2: q2.request.id, vehicleId: v.vehicle.id };
}
type W = Awaited<ReturnType<typeof world>>;
/** سفر تمام می‌شود و دو طرف نظر می‌دهند */
async function finishAndReview(w: W) {
  w.kit.clock.advance(DAY);
  assert.ok((await completeRide(w.kit.c, w.D.user.id, w.rideId)).ok);
  assert.deepEqual(await createReview(w.kit.c, w.P1.user, w.rideId, { revieweeId: w.D.user.id, rating: 5, comment: "راننده خوب بود" }), { ok: true });
  assert.deepEqual(await createReview(w.kit.c, w.D.user, w.rideId, { revieweeId: w.P1.user.id, rating: 4, comment: "مسافر منظم" }), { ok: true });
}

test("درخواست حذف: عبارت تأیید، کد پیامکی، زمان‌بندی ۷ روزه، idempotent و لغو", async () => {
  const w = await world();
  const { kit, P2 } = w; // P2 فقط درخواست در انتظار دارد ⇒ مانع نیست
  assert.equal(await getDeletionStatus(kit.c, P2.user), null);

  const v = await schedule(kit, P2.user, "حذف");
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.code, "VALIDATION");
  assert.deepEqual(await requestDeletion(kit.c, P2.user, { code: "123456", confirm: DELETE_CONFIRM_PHRASE, ip: uniqueIp() }), { ok: false, code: "INVALID_CODE" });
  assert.deepEqual(await requestDeletion(kit.c, P2.user, { code: undefined, confirm: DELETE_CONFIRM_PHRASE, ip: uniqueIp() }), { ok: false, code: "INVALID_CODE" });
  assert.equal(normalizeConfirm("  حذف\u200cحساب "), "حذف حساب");
  assert.equal(normalizeConfirm("حذف حسابي".slice(0, -1) + "ی").length > 0, true);

  const before = kit.clock.now;
  const ok = await schedule(kit, P2.user, "  حذف  حساب ");
  assert.ok(ok.ok, JSON.stringify(ok));
  if (!ok.ok) return;
  const st = await getDeletionStatus(kit.c, P2.user);
  assert.equal(st?.scheduledAt, ok.scheduledAt);
  const delta = new Date(ok.scheduledAt).getTime() - before.getTime();
  assert.ok(delta >= ACCOUNT_POLICY.graceDays * DAY && delta < ACCOUNT_POLICY.graceDays * DAY + 5 * 60_000);
  // ثبت دوباره: بدون کد، همان زمان‌بندی
  assert.deepEqual(await requestDeletion(kit.c, P2.user, { ip: uniqueIp() }), { ok: true, scheduledAt: ok.scheduledAt });
  // تا پیش از مهلت هیچ چیز پاک نمی‌شود
  assert.deepEqual(await processDueDeletions(kit.c), { deleted: 0, cancelled: 0, failed: 0 });
  assert.equal(kit.store.users.get(P2.user.id)!.status, "active");

  assert.equal(await cancelDeletion(kit.c, P2.user), true);
  assert.equal(await cancelDeletion(kit.c, P2.user), false);
  assert.equal(await getDeletionStatus(kit.c, P2.user), null);
});

test("موانع: سفر فعال (راننده/مسافر تأییدشده)، گروه فعال، تعلیق و نقش ناظر؛ بعد از رفع مانع ممکن است", async () => {
  const w = await world();
  const { kit } = w;
  const confirmAnd = async (u: Who["user"]) => schedule(kit, u);

  const d = await confirmAnd(w.D.user);
  assert.equal(d.ok, false);
  if (!d.ok && d.code === "ACTIVE_TRIPS") assert.equal(d.rides, 1);
  else assert.fail("باید ACTIVE_TRIPS باشد: " + JSON.stringify(d));
  const p = await confirmAnd(w.P1.user);
  assert.ok(!p.ok && p.code === "ACTIVE_TRIPS");
  assert.deepEqual(await activeTrips(kit.c, w.P2.user.id), { rides: 0, groups: 0 }, "درخواست در انتظار مانع نیست");
  assert.deepEqual(await activeTrips(kit.c, w.O.user.id), { rides: 0, groups: 0 });

  // گروه تاکسی باز
  const g = await createGroup(kit.c, w.O.user, { originLabel: "دانشگاه سمنان", destLabel: "فرودگاه امام", date: "2026-11-10", time: "10:00", targetSize: 3 });
  assert.ok(g.ok);
  const og = await confirmAnd(w.O.user);
  assert.ok(!og.ok && og.code === "ACTIVE_TRIPS" && og.groups === 1, JSON.stringify(og));

  // تعلیق و نقش ناظر
  kit.store.users.get(w.P2.user.id)!.status = "suspended";
  assert.deepEqual(await requestDeletion(kit.c, w.P2.user, { ip: uniqueIp() }), { ok: false, code: "NOT_ALLOWED" });
  kit.store.users.get(w.P2.user.id)!.status = "active";
  kit.store.users.get(w.P2.user.id)!.role = "moderator";
  assert.deepEqual(await requestDeletion(kit.c, w.P2.user, { ip: uniqueIp() }), { ok: false, code: "NOT_ALLOWED" });
  kit.store.users.get(w.P2.user.id)!.role = "student";

  // رفع مانع: راننده سفر را لغو می‌کند ⇒ هر دو آزادند
  assert.ok((await cancelRide(kit.c, w.D.user.id, w.rideId, "تغییر برنامه")).ok);
  assert.ok((await confirmAnd(w.D.user)).ok);
  assert.ok((await confirmAnd(w.P1.user)).ok);
});

test("حذف نهایی (پس از مهلت): داده‌ی شخصی پاک، تاریخچه‌ی دیگران ناشناس می‌ماند، شماره آزاد می‌شود", async () => {
  const w = await world();
  const { kit, P1 } = w;
  await finishAndReview(w);
  const id = P1.user.id;
  const phone = "09122220000";
  const token = P1.token;
  assert.ok(await authenticate(kit.c, token));
  assert.ok((await schedule(kit, P1.user)).ok);

  kit.clock.advance(ACCOUNT_POLICY.graceDays * DAY + 1000);
  const out = await runCleanup(kit.c);
  assert.equal(out.accountsDeleted, 1);
  assert.equal(out.accountDeletionsFailed, 0);

  const u = kit.store.users.get(id)!;
  assert.equal(u.status, "deactivated");
  assert.equal(u.displayName, "کاربر حذف‌شده");
  assert.equal(u.phoneEnc, "");
  assert.ok(u.phoneHash.startsWith("deleted:"));
  assert.ok(!JSON.stringify(u).includes("9122220000"));
  assert.equal(await authenticate(kit.c, token), null, "نشست‌ها بسته شده‌اند");
  assert.ok(![...kit.store.sessions.values()].some((s) => s.userId === id));

  // پاک‌شده‌ها
  assert.equal(kit.store.profiles.has(id), false);
  assert.equal([...kit.store.submissions.values()].filter((s) => s.userId === id).length, 0);
  assert.equal(kit.store.documents.size, 0);
  assert.equal(kit.storage.objects.has(w.key), false, "فایل تصویر کارت از ذخیره‌ساز پاک شده");
  assert.equal(kit.store.notifications.filter((n) => n.userId === id).length, 0);
  assert.equal(kit.store.messages.filter((m) => m.senderId === id).length, 0);
  assert.equal([...kit.store.saved.keys()].filter((k) => k.startsWith(id)).length, 0);
  assert.equal([...kit.store.shares.values()].filter((s) => s.userId === id).length, 0);
  assert.equal(kit.store.deletions.has(id), false);
  assert.equal([...kit.store.requests.values()].find((q) => q.id === w.q1)!.message, null);

  // ماندنی‌ها (ناشناس)
  assert.equal(kit.store.messages.filter((m) => m.senderId === w.D.user.id).length, 1, "پیام‌های دیگران دست‌نخورده");
  assert.equal(kit.store.reviews.length, 2);
  assert.equal(kit.store.reviews.find((r) => r.reviewerId === id)!.comment, "راننده خوب بود");
  const rating = await getRating(kit.c, w.D.user.id, true);
  assert.ok(rating.recent.some((r) => r.reviewerFirstName === "کاربر" && r.comment === "راننده خوب بود"), "نظر بدون نام اصلی نمایش داده می‌شود");
  assert.equal(kit.store.reports.filter((r) => r.reporterId === id).length, 1);
  assert.ok(kit.store.participants.has(`${w.rideId}:${id}`));
  assert.ok(kit.store.profiles.has(w.D.user.id) && kit.store.users.get(w.D.user.id)!.status === "active", "کاربران دیگر دست‌نخورده");

  // شماره‌ی دانشجویی آزاد شد و شماره‌ی موبایل می‌تواند حساب تازه بسازد
  const taken = await updateMe(kit.c, w.O.user.id, { displayName: "مریم صادقی", universityId: w.uni, fieldOfStudy: "مهندسی", studentNumber: "400000002" });
  assert.equal(taken.ok, true);
  const again = await loginAs(kit, phone);
  assert.notEqual(again.user.id, id);

  // idempotent
  assert.equal((await runCleanup(kit.c)).accountsDeleted, 0);
  assert.equal(await purgeAccount(kit.c, id), "cancelled_ineligible");
  assert.deepEqual(await buildDataExport(kit.c, u), { ok: false, code: "ACCOUNT_INACTIVE" });
  assert.equal(await getPublicDriverProfile(kit.c, id), null);
});

test("حذف راننده: پلاک و یادداشت‌ها پاک، نمایه ۴۰۴، و دیگران «کاربر» را به‌جای نام می‌بینند", async () => {
  const w = await world();
  const { kit, D } = w;
  await finishAndReview(w);
  assert.ok((await schedule(kit, D.user)).ok);
  kit.clock.advance(ACCOUNT_POLICY.graceDays * DAY + 1000);
  assert.deepEqual(await processDueDeletions(kit.c), { deleted: 1, cancelled: 0, failed: 0 });

  const veh = kit.store.vehicles.get(w.vehicleId)!;
  assert.equal(veh.plateEnc, "");
  assert.equal(veh.plateLast2, "--");
  assert.equal(veh.status, "disabled");
  const ride = kit.store.rides.get(w.rideId)!;
  assert.equal(ride.notes, null);
  assert.equal(ride.pickupDetails, null);
  assert.equal(ride.status, "completed", "سفر برای تاریخچه می‌ماند");
  assert.equal(await getPublicDriverProfile(kit.c, D.user.id), null);
  const detail = await getRideDetail(kit.c, w.rideId, w.P1.user);
  assert.equal(detail?.driver.firstName, "کاربر");
  const all = JSON.stringify([...kit.store.users.values()].find((x) => x.id === D.user.id));
  assert.ok(!all.includes("9121110000") && !all.includes("علی"));
});

test("بازبینی هنگام حذف: تعلیق در مهلت ⇒ لغو؛ سفر فعالِ تازه ⇒ لغو + اعلان؛ هیچ‌کدام ناشناس نمی‌شوند", async () => {
  const w = await world();
  const { kit } = w;
  // P2: در مهلت تعلیق می‌شود (فرار از تعلیق ممکن نیست)
  assert.ok((await schedule(kit, w.P2.user)).ok);
  kit.store.users.get(w.P2.user.id)!.status = "suspended";
  // D: سفرش را لغو، حذف را زمان‌بندی، و سپس سفر تازه ثبت می‌کند
  assert.ok((await cancelRide(kit.c, w.D.user.id, w.rideId, "تغییر برنامه")).ok);
  assert.ok((await schedule(kit, w.D.user)).ok);
  const nr = await createRide(kit.c, w.D.user, { vehicleId: w.vehicleId, originLabel: "تهران", destLabel: "مشهد", date: "2026-11-20", time: "07:30", seats: 2, fareToman: 250000 });
  assert.ok(nr.ok);

  kit.clock.advance(ACCOUNT_POLICY.graceDays * DAY + 1000);
  assert.deepEqual(await processDueDeletions(kit.c), { deleted: 0, cancelled: 2, failed: 0 });
  assert.equal(kit.store.users.get(w.P2.user.id)!.status, "suspended");
  assert.equal(kit.store.users.get(w.P2.user.id)!.displayName, "رضا کریمی");
  assert.equal(kit.store.users.get(w.D.user.id)!.status, "active");
  assert.equal(kit.store.users.get(w.D.user.id)!.displayName, "علی رضایی");
  assert.equal(kit.store.deletions.size, 0);
  assert.ok(kit.store.notifications.some((n) => n.userId === w.D.user.id && n.kind === "account_deletion_cancelled"));
  assert.ok(!kit.store.notifications.some((n) => n.userId === w.P2.user.id && n.kind === "account_deletion_cancelled"));
});

test("خطای ذخیره‌ساز: حذف انجام نمی‌شود، زمان‌بندی می‌ماند، اجرای بعدی تمامش می‌کند", async () => {
  const w = await world();
  const { kit, P1 } = w;
  await finishAndReview(w);
  assert.ok((await schedule(kit, P1.user)).ok);
  kit.clock.advance(ACCOUNT_POLICY.graceDays * DAY + 1000);
  const real = kit.storage.delete.bind(kit.storage);
  kit.storage.delete = async () => {
    throw new Error("down");
  };
  assert.deepEqual(await processDueDeletions(kit.c), { deleted: 0, cancelled: 0, failed: 1 });
  assert.equal(kit.store.users.get(P1.user.id)!.status, "active");
  assert.equal(kit.store.deletions.has(P1.user.id), true);
  assert.equal(kit.store.profiles.has(P1.user.id), true);
  kit.storage.delete = real;
  assert.deepEqual(await processDueDeletions(kit.c), { deleted: 1, cancelled: 0, failed: 0 });
  assert.equal(kit.store.users.get(P1.user.id)!.status, "deactivated");
});

test("دانلود داده‌ها: داده‌ی خود کاربر (رمزگشایی‌شده) هست؛ داده‌ی دیگران نیست؛ سقف روزانه", async () => {
  const w = await world();
  const { kit, D } = w;
  await finishAndReview(w);
  const r = await buildDataExport(kit.c, D.user);
  assert.ok(r.ok);
  if (!r.ok) return;
  const data = r.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.equal(data.format, "hamsafaryab-data-export");
  assert.ok(String(data.account.phone).includes("9121110000"));
  assert.equal(data.profile.studentNumber, "400000001");
  assert.equal(data.profile.university, "دانشگاه تهران");
  assert.ok(String(data.vehicles[0].plate).includes("345"));
  assert.equal(data.ridesAsDriver[0].notes, "یادداشت خصوصی");
  assert.equal(data.ridesAsDriver[0].pickupDetails, "جلوی در شرقی");
  assert.equal(data.reviewsReceived[0].comment, "راننده خوب بود");
  assert.equal(data.reviewsWritten[0].comment, "مسافر منظم");
  assert.equal(data.messagesSent.length, 1);
  assert.ok(Array.isArray(data.notIncluded) && data.notIncluded.length >= 3);
  const json = JSON.stringify(data);
  for (const other of ["9122220000", "9123330000", "9124440000", "سارا", "احمدی", "رضا کریمی", "مریم", "400000002", "400000003", "phoneHash", "plateEnc", "tokenHash"]) assert.ok(!json.includes(other), `نشت داده‌ی دیگران/داخلی: ${other}`);

  // P1: درخواست‌ها و پیام خودش؛ پیام راننده نیست
  const p1 = (await buildDataExport(kit.c, w.P1.user)) as { ok: true; data: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  assert.equal(p1.data.requestsAsPassenger[0].message, "سلام، یک صندلی لازم دارم");
  assert.equal(p1.data.requestsAsPassenger[0].ride.origin, "سمنان");
  assert.equal(p1.data.messagesSent[0].body, "سلام، ساعت ۸:۴۵ می‌رسم");
  assert.ok(!JSON.stringify(p1.data).includes("علی") && !JSON.stringify(p1.data).includes("400000001"));

  // سقف روزانه
  for (let i = 1; i < ACCOUNT_POLICY.exportsPerDay; i++) assert.ok((await buildDataExport(kit.c, D.user)).ok);
  assert.deepEqual(await buildDataExport(kit.c, D.user), { ok: false, code: "RATE_LIMITED" });
  kit.clock.advance(DAY + 1000);
  assert.ok((await buildDataExport(kit.c, D.user)).ok);
});

test("API: ورود لازم، CSRF، اعتبارسنجی، زمان‌بندی/وضعیت/لغو و دانلود با هدرهای درست", async () => {
  const w = await world();
  const { kit, P2 } = w;
  assert.equal((await otpRoute.POST(req("/api/me/deletion/otp", "POST", { body: {} }))).status, 401);
  assert.equal((await otpRoute.POST(req("/api/me/deletion/otp", "POST", { cookie: P2.cookie, body: {}, origin: "https://evil.example" }))).status, 403);
  assert.equal((await deletionRoute.GET(req("/api/me/deletion", "GET"))).status, 401);
  assert.equal((await deletionRoute.POST(req("/api/me/deletion", "POST", { body: {} }))).status, 401);
  assert.equal((await deletionRoute.DELETE(req("/api/me/deletion", "DELETE"))).status, 401);
  assert.equal((await exportRoute.GET(req("/api/me/export", "GET"))).status, 401);

  kit.clock.advance(61_000);
  assert.equal((await otpRoute.POST(req("/api/me/deletion/otp", "POST", { cookie: P2.cookie, body: {} }))).status, 202);
  const code = kit.sms.outbox[kit.sms.outbox.length - 1]!.code;
  const bad = await deletionRoute.POST(req("/api/me/deletion", "POST", { cookie: P2.cookie, body: { code, confirm: "نه" } }));
  assert.equal(bad.status, 400);
  assert.ok(((await bad.json()) as { error: { fields: Record<string, string> } }).error.fields.confirm);
  const wrong = await deletionRoute.POST(req("/api/me/deletion", "POST", { cookie: P2.cookie, body: { code: "000000", confirm: DELETE_CONFIRM_PHRASE } }));
  assert.equal(wrong.status, 400);
  assert.equal(((await wrong.json()) as { error: { code: string } }).error.code, "INVALID_CODE");

  const ok = await deletionRoute.POST(req("/api/me/deletion", "POST", { cookie: P2.cookie, body: { code, confirm: DELETE_CONFIRM_PHRASE } }));
  assert.equal(ok.status, 202);
  const okBody = (await ok.json()) as { scheduledAt: string; graceDays: number };
  assert.equal(okBody.graceDays, ACCOUNT_POLICY.graceDays);
  const st = (await (await deletionRoute.GET(req("/api/me/deletion", "GET", { cookie: P2.cookie }))).json()) as { deletion: { scheduledAt: string } | null };
  assert.equal(st.deletion?.scheduledAt, okBody.scheduledAt);
  assert.deepEqual(await (await deletionRoute.DELETE(req("/api/me/deletion", "DELETE", { cookie: P2.cookie }))).json(), { cancelled: true });
  assert.deepEqual(await (await deletionRoute.DELETE(req("/api/me/deletion", "DELETE", { cookie: P2.cookie }))).json(), { cancelled: false });

  // مسافر تأییدشده با سفر فعال: ۴۰۹ با شمارش
  kit.clock.advance(61_000);
  assert.equal((await otpRoute.POST(req("/api/me/deletion/otp", "POST", { cookie: w.P1.cookie, body: {} }))).status, 202);
  const code1 = kit.sms.outbox[kit.sms.outbox.length - 1]!.code;
  const blocked = await deletionRoute.POST(req("/api/me/deletion", "POST", { cookie: w.P1.cookie, body: { code: code1, confirm: DELETE_CONFIRM_PHRASE } }));
  assert.equal(blocked.status, 409);
  assert.equal(((await blocked.json()) as { error: { code: string } }).error.code, "ACTIVE_TRIPS");

  const ex = await exportRoute.GET(req("/api/me/export", "GET", { cookie: P2.cookie }));
  assert.equal(ex.status, 200);
  assert.match(ex.headers.get("content-disposition") ?? "", /attachment/);
  assert.match(ex.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(((await ex.json()) as { format: string }).format, "hamsafaryab-data-export");
});

test("پیکربندی و متن: کلاینت از server نمی‌خواند؛ صفحه خصوصی؛ متن‌های حریم خصوصی با ثابت‌ها هم‌خوان", () => {
  const comp = src("components/profile/DeleteAccount.tsx");
  assert.match(comp, /^"use client"/);
  assert.ok(!/^import(?! type).*server\//m.test(comp));
  assert.match(comp, /window\.confirm/, "اقدام مخرب تأیید نهایی دارد");
  const page = src("app/profile/account/page.tsx");
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(page, /index: false/);
  assert.ok(src("app/profile/page.tsx").includes('href="/profile/account"'));
  const text = JSON.stringify([PRIVACY, FAQ]);
  const p = toPersianDigits;
  assert.ok(text.includes(`حذف ${p(ACCOUNT_POLICY.graceDays)} روز بعد`), "مهلت حذف");
  assert.ok(text.includes(`حداکثر ${p(ACCOUNT_POLICY.exportsPerDay)} بار در روز`), "سقف دانلود");
  assert.ok(FAQ.items.some((i) => /حذف/.test(i.q)) && FAQ.items.some((i) => /دریافت/.test(i.q)));
  assert.ok(!/هنوز نه؛ این امکان/.test(text), "متن قدیمیِ «حذف حساب نیست» نباید بماند");
});
