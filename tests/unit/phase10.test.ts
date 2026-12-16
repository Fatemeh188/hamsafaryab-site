import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, completeRide, createRide } from "../../server/rides/service";
import { createRequest, decideRequest } from "../../server/requests/service";
import { createShare, countMyActiveShares, getSharedRide, revokeMyShares } from "../../server/shares/service";
import { runCleanup } from "../../server/maintenance";
import { sha256Hex } from "../../server/crypto";
import { SHARE_POLICY, SHARE_TOKEN_RE } from "../../lib/share";
import { toPersianDigits } from "../../lib/i18n/digits";
import { FAQ, PRIVACY } from "../../lib/content/info";
import { PRIVATE_PATH_PREFIXES } from "../../lib/security/csp";
import * as sharesRoute from "../../app/api/rides/[id]/shares/route";

const ROOT = join(__dirname, "..", "..");
const src = (p: string) => readFileSync(join(ROOT, p), "utf8");
const ORIGIN = "http://localhost:3000";
const call = (method: string, id: string, cookie?: string, origin: string = ORIGIN) =>
  new Request(`${ORIGIN}/api/rides/${id}/shares`, { method, headers: { origin, ...(cookie ? { cookie } : {}) } });
const P = (id: string) => ({ params: Promise.resolve({ id }) });

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

/** راننده + دو مسافر تأییدشده (الف، ب) + یک مسافر در انتظار + یک بیگانه */
async function world() {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const driver = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const pa = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const pb = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const pending = await student(kit, uni, "09124440000", "نگار حسینی", "400000004");
  const out = await student(kit, uni, "09125550000", "مریم صادقی", "400000005");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000, notes: "یادداشت خصوصی", pickupDetails: "جلوی در شرقی" });
  if (!r.ok) throw new Error("ride");
  const reqs: Record<string, string> = {};
  for (const [k, p] of [["a", pa], ["b", pb]] as const) {
    const q = await createRequest(kit.c, p.user, r.ride.id, {});
    if (!q.ok) throw new Error("req");
    reqs[k] = q.request.id;
    await decideRequest(kit.c, driver.user, q.request.id, "accept");
  }
  assert.ok((await createRequest(kit.c, pending.user, r.ride.id, {})).ok);
  return { kit, driver, pa, pb, pending, out, rideId: r.ride.id, reqs };
}
type W = Awaited<ReturnType<typeof world>>;
async function mk(w: W, who: { user: Parameters<typeof createShare>[1] }) {
  const r = await createShare(w.kit.c, who.user, w.rideId);
  assert.ok(r.ok, JSON.stringify(r));
  return r as Extract<typeof r, { ok: true }>;
}

test("ساخت لینک: راننده و مسافر تأییدشده می‌توانند؛ بیگانه/در انتظار/شناسه‌ی بد/سفر لغو ⇒ ۴۰۴", async () => {
  const w = await world();
  const { kit } = w;
  assert.ok((await createShare(kit.c, w.driver.user, w.rideId)).ok);
  assert.ok((await createShare(kit.c, w.pa.user, w.rideId)).ok);
  for (const who of [w.out, w.pending]) assert.deepEqual(await createShare(kit.c, who.user, w.rideId), { ok: false, code: "NOT_FOUND" });
  for (const bad of ["abc", "", "../x", "00000000-0000-0000-0000-000000000000"]) assert.deepEqual(await createShare(kit.c, w.driver.user, bad), { ok: false, code: "NOT_FOUND" }, bad);
  const inactive = { ...w.pb.user, status: "suspended" as const };
  assert.deepEqual(await createShare(kit.c, inactive, w.rideId), { ok: false, code: "ACCOUNT_INACTIVE" });
  assert.ok((await cancelRide(kit.c, w.driver.user.id, w.rideId, "تغییر برنامه")).ok);
  assert.deepEqual(await createShare(kit.c, w.driver.user, w.rideId), { ok: false, code: "NOT_FOUND" });
});

test("توکن: ۲۵۶ بیت تصادفی، فقط هش ذخیره می‌شود، اعتبار تا ۲۴ ساعت پس از حرکت", async () => {
  const w = await world();
  const a = await mk(w, w.driver);
  const b = await mk(w, w.driver);
  assert.ok(SHARE_TOKEN_RE.test(a.token) && a.path === `/s/${a.token}`);
  assert.notEqual(a.token, b.token);
  const stored = JSON.stringify([...w.kit.store.shares.values()]);
  assert.ok(!stored.includes(a.token) && stored.includes(sha256Hex(a.token)), "توکن خام نباید ذخیره شود");
  const ride = w.kit.store.rides.get(w.rideId)!;
  assert.equal(a.expiresAt, new Date(ride.departureAt.getTime() + SHARE_POLICY.expiresAfterDepartureHours * 3_600_000).toISOString());
  assert.equal(b.active, 2);
});

test("نمای عمومی: فقط داده‌ی کم‌خطر؛ هیچ راز یا نام دیگران نشت نمی‌کند", async () => {
  const w = await world();
  const { kit } = w;
  const fromPassenger = await getSharedRide(kit.c, (await mk(w, w.pa)).token);
  const fromDriver = await getSharedRide(kit.c, (await mk(w, w.driver)).token);
  assert.ok(fromPassenger && fromDriver);
  assert.deepEqual(fromPassenger.sharedBy, { firstName: "سارا", role: "passenger" });
  assert.deepEqual(fromDriver.sharedBy, { firstName: "علی", role: "driver" });
  assert.equal(fromPassenger.driverFirstName, "علی");
  assert.equal(fromPassenger.phase, "upcoming");
  assert.equal(fromPassenger.vehicle?.plateLast2, "67");
  assert.equal(fromPassenger.originLabel, "سمنان");

  const dm = kit.store.users.get(w.driver.user.id)!;
  for (const v of [fromPassenger, fromDriver]) {
    const json = JSON.stringify(v);
    const secrets = ["09121110000", "09122220000", "09123330000", "رضایی", "احمدی", "کریمی", "حسینی", "رضا", "نگار", "400000001", "345", "12 ب", dm.phoneHash, dm.phoneEnc, "یادداشت خصوصی", "جلوی در شرقی", "fareToman", "plateEnc", "userId"];
    for (const s of secrets) assert.ok(!json.includes(s), `نشت: ${s}`);
  }
});

test("لینک نامعتبر: قالب بد/ناموجود/لغو/منقضی/اشتراک‌گذار از سفر خارج/تعلیق ⇒ همگی null", async () => {
  const w = await world();
  const { kit } = w;
  const bad = ["", "abc", "x".repeat(43) + "!", "x".repeat(42), "x".repeat(44), "A".repeat(43), "' OR 1=1 --".padEnd(43, "a"), "../".repeat(15), 42 as unknown as string, null as unknown as string];
  for (const t of bad) assert.equal(await getSharedRide(kit.c, t), null, String(t).slice(0, 14));

  const pa = await mk(w, w.pa);
  const pb = await mk(w, w.pb);
  assert.ok(await getSharedRide(kit.c, pa.token));

  // اشتراک‌گذار از سفر خارج می‌شود ⇒ لینکش می‌میرد؛ لینک دیگری بی‌تأثیر است
  assert.ok(await kit.c.store.withdrawAccepted(w.reqs.a!, w.pa.user.id, false, kit.clock.now));
  assert.equal(await getSharedRide(kit.c, pa.token), null);
  assert.ok(await getSharedRide(kit.c, pb.token));

  // تعلیق اشتراک‌گذار
  kit.store.users.get(w.pb.user.id)!.status = "suspended";
  assert.equal(await getSharedRide(kit.c, pb.token), null);
  kit.store.users.get(w.pb.user.id)!.status = "active";
  assert.ok(await getSharedRide(kit.c, pb.token));

  // لغو توسط خود کاربر
  assert.deepEqual(await revokeMyShares(kit.c, w.pb.user, w.rideId), { revoked: 1 });
  assert.equal(await getSharedRide(kit.c, pb.token), null);
});

test("مراحل سفر: آینده ⇒ حرکت‌کرده ⇒ پایان‌یافته ⇒ منقضی؛ لغو سفر: لینک راننده «لغو شده»، لینک مسافر (حذف‌شده) بسته", async () => {
  const w = await world();
  const { kit } = w;
  const d = await mk(w, w.driver);
  assert.equal((await getSharedRide(kit.c, d.token))?.phase, "upcoming");
  kit.clock.advance(20 * 3_600_000); // ۲۰ ساعت: بعد از حرکت
  assert.equal((await getSharedRide(kit.c, d.token))?.phase, "departed");
  assert.ok((await completeRide(kit.c, w.driver.user.id, w.rideId)).ok);
  assert.equal((await getSharedRide(kit.c, d.token))?.phase, "completed");
  kit.clock.advance(30 * 3_600_000);
  assert.equal(await getSharedRide(kit.c, d.token), null, "پس از انقضا بسته می‌شود");
  assert.deepEqual(await createShare(kit.c, w.driver.user, w.rideId), { ok: false, code: "NOT_FOUND" });

  const w2 = await world();
  const dr = await mk(w2, w2.driver);
  const pa = await mk(w2, w2.pa);
  assert.ok((await cancelRide(w2.kit.c, w2.driver.user.id, w2.rideId, "تغییر برنامه")).ok);
  assert.equal((await getSharedRide(w2.kit.c, dr.token))?.phase, "cancelled");
  assert.equal(await getSharedRide(w2.kit.c, pa.token), null);
});

test("سقف و نرخ: ۴امین لینک فعال رد می‌شود؛ توقف همه را می‌بندد و idempotent است و لینک دیگران را نمی‌بندد", async () => {
  const w = await world();
  const { kit } = w;
  const tokens: string[] = [];
  for (let i = 0; i < SHARE_POLICY.maxActivePerRide; i++) tokens.push((await mk(w, w.pa)).token);
  assert.deepEqual(await createShare(kit.c, w.pa.user, w.rideId), { ok: false, code: "TOO_MANY" });
  const driverLink = await mk(w, w.driver); // سقف برای هر کاربر جداست
  assert.equal(await countMyActiveShares(kit.c, w.pa.user, w.rideId), 3);
  assert.deepEqual(await revokeMyShares(kit.c, w.pa.user, w.rideId), { revoked: 3 });
  assert.deepEqual(await revokeMyShares(kit.c, w.pa.user, w.rideId), { revoked: 0 });
  for (const t of tokens) assert.equal(await getSharedRide(kit.c, t), null);
  assert.ok(await getSharedRide(kit.c, driverLink.token), "لینک راننده دست‌نخورده است");
  assert.ok((await createShare(kit.c, w.pa.user, w.rideId)).ok);
  assert.deepEqual(await revokeMyShares(kit.c, w.pa.user, "abc"), { revoked: 0 });

  // سقف روزانه‌ی ساخت (۲۰)
  let limited = false;
  for (let i = 0; i < SHARE_POLICY.createsPerDay + 2 && !limited; i++) {
    const r = await createShare(kit.c, w.pb.user, w.rideId);
    if (!r.ok && r.code === "RATE_LIMITED") limited = true;
    else await revokeMyShares(kit.c, w.pb.user, w.rideId);
  }
  assert.ok(limited, "محدودیت نرخ اعمال نشد");
});

test("API: بدون ورود ۴۰۱؛ CSRF ۴۰۳؛ بیگانه ۴۰۴؛ ساخت ۲۰۱ با no-store؛ توقف", async () => {
  const w = await world();
  assert.equal((await sharesRoute.POST(call("POST", w.rideId), P(w.rideId))).status, 401);
  assert.equal((await sharesRoute.POST(call("POST", w.rideId, w.driver.cookie, "https://evil.example"), P(w.rideId))).status, 403);
  assert.equal((await sharesRoute.POST(call("POST", w.rideId, w.out.cookie), P(w.rideId))).status, 404);
  assert.equal((await sharesRoute.POST(call("POST", "abc", w.driver.cookie), P("abc"))).status, 404);

  const res = await sharesRoute.POST(call("POST", w.rideId, w.pa.cookie), P(w.rideId));
  assert.equal(res.status, 201);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/);
  const body = (await res.json()) as { path: string; expiresAt: string; active: number };
  assert.match(body.path, /^\/s\/[A-Za-z0-9_-]{43}$/);
  assert.equal(body.active, 1);
  assert.ok(await getSharedRide(w.kit.c, body.path.slice(3)));

  assert.equal((await sharesRoute.DELETE(call("DELETE", w.rideId), P(w.rideId))).status, 401);
  const del = await sharesRoute.DELETE(call("DELETE", w.rideId, w.pa.cookie), P(w.rideId));
  assert.deepEqual(await del.json(), { revoked: 1 });
  assert.equal(await getSharedRide(w.kit.c, body.path.slice(3)), null);
});

test("پاک‌سازی: لینک‌های منقضی‌شده ۷ روز بعد حذف می‌شوند", async () => {
  const w = await world();
  await mk(w, w.driver);
  await mk(w, w.pa);
  assert.equal((await runCleanup(w.kit.c)).shares, 0);
  w.kit.clock.advance(2 * 86_400_000); // منقضی ولی هنوز در مهلت
  assert.equal((await runCleanup(w.kit.c)).shares, 0);
  w.kit.clock.advance(8 * 86_400_000);
  assert.equal((await runCleanup(w.kit.c)).shares, 2);
  assert.equal(w.kit.store.shares.size, 0);
});

test("UI و پیکربندی: صفحه‌ی /s بدون ایندکس و بدون Referer؛ کلاینت‌ها از server نمی‌خوانند؛ SOS صادق است", () => {
  const page = src("app/s/[token]/page.tsx");
  assert.match(page, /dynamic = "force-dynamic"/);
  assert.match(page, /index: false/);
  assert.match(page, /referrer: "no-referrer"/);
  assert.match(page, /موقعیت زنده ندارد/);
  assert.ok((PRIVATE_PATH_PREFIXES as readonly string[]).includes("/s"));
  assert.ok(src("app/robots.ts").includes('"/s/"'));
  for (const f of ["components/rides/SharePanel.tsx", "components/rides/SosButton.tsx"]) {
    const s = src(f);
    assert.match(s, /^"use client"/);
    assert.ok(!/^import(?! type).*server\//m.test(s), `${f}: import مقداری از server`);
  }
  assert.match(src("components/rides/SosButton.tsx"), /به هیچ‌کس خبری نمی‌رسد/);
  assert.match(src("components/rides/SosButton.tsx"), /tel:\$\{n\.number\}/);
  const ride = src("app/rides/[id]/page.tsx");
  assert.ok(ride.includes("<SharePanel") && ride.includes("<SosButton"));
});

test("متن‌ها: اشتراک سفر و SOS با رفتار واقعی کد هم‌خوان‌اند", () => {
  const p = toPersianDigits;
  const text = JSON.stringify([FAQ, PRIVACY]);
  assert.ok(text.includes(`پیوند تا ${p(SHARE_POLICY.expiresAfterDepartureHours)} ساعت پس از زمان حرکت`), "اعتبار پیوند");
  assert.ok(text.includes(`حداکثر ${p(SHARE_POLICY.maxActivePerRide)} پیوند فعال`), "سقف پیوند");
  assert.ok(FAQ.items.some((i) => /تماس اضطراری/.test(i.q) && /به هیچ‌کس خبری نمی‌رسد/.test(i.a)));
  assert.ok(!/ردیابی زنده|موقعیت لحظه‌ای/.test(text), "ادعای ردیابی زنده نباید باشد");
});
