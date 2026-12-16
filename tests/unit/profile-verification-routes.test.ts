import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { makeKit, loginAs, seedUniversity, uniqueIp, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { decideVerification, getDocumentUrlForReviewer, submitVerification } from "../../server/users/verification";
import { runCleanup } from "../../server/maintenance";
import { isSameOriginRequest, getClientIp } from "../../server/http/security";
import * as meRoute from "../../app/api/me/route";
import * as verRoute from "../../app/api/verification/route";
import * as reqRoute from "../../app/api/auth/otp/request/route";
import * as verifyRoute from "../../app/api/auth/otp/verify/route";
import * as logoutRoute from "../../app/api/auth/logout/route";
import * as uniRoute from "../../app/api/universities/route";
import * as cronRoute from "../../app/api/cron/cleanup/route";

const ORIGIN = "http://localhost:3000";
const profileBody = (universityId: string, over: Record<string, unknown> = {}) => ({ displayName: "علی رضایی", universityId, fieldOfStudy: "مهندسی کامپیوتر", studentNumber: "۴۰۰۱۲۳۴۵۶", gender: "male", ...over });
const png = () => sharp({ create: { width: 300, height: 200, channels: 3, background: "#336" } }).png().toBuffer();

async function setup(phone = "09121110000") {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const who = await loginAs(kit, phone);
  return { kit, uni, ...who };
}
const post = (url: string, body: unknown, cookie?: string, extra: Record<string, string> = {}) =>
  new Request(ORIGIN + url, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}), ...extra }, body: JSON.stringify(body) });

// ---------- پروفایل ----------
test("پروفایل: اعتبارسنجی، دانشگاه، یکتایی شماره، ماسک، رمزنگاری", async () => {
  const { kit, uni, user } = await setup();
  const bad = await updateMe(kit.c, user.id, { displayName: "a1", universityId: "x", fieldOfStudy: "", studentNumber: "12" });
  assert.equal(bad.ok, false);
  if (!bad.ok && bad.code === "VALIDATION") assert.deepEqual(Object.keys(bad.fields).sort(), ["displayName", "fieldOfStudy", "studentNumber", "universityId"]);
  const nouni = await updateMe(kit.c, user.id, profileBody("018f0000-0000-7000-8000-000000000000"));
  assert.equal(nouni.ok === false && nouni.code, "UNIVERSITY_INVALID");

  const ok = await updateMe(kit.c, user.id, { ...profileBody(uni, { gender: "male" }), role: "admin", id: "evil", verificationState: "approved" });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.me.profile?.studentNumberMasked, "••••••456");
    assert.equal(ok.me.onboardingComplete, true);
    assert.equal(ok.me.role, "student");
    assert.equal(ok.me.verification.state, "not_submitted");
    assert.equal(JSON.stringify(ok.me).includes("400123456"), false);
  }
  const p = kit.store.profiles.get(user.id)!;
  assert.equal(p.studentNumberEnc.startsWith("v1:"), true);
  assert.equal(p.studentNumberEnc.includes("400123456"), false);

  const other = await loginAs(kit, "09122220000");
  const dup = await updateMe(kit.c, other.user.id, profileBody(uni, { displayName: "سارا احمدی" }));
  assert.equal(dup.ok === false && dup.code, "STUDENT_NUMBER_TAKEN");
});

test("احراز: ارسال، رد تصویر جعلی، ماسک، قفل pending، تأیید، ریست پس از تغییر", async () => {
  const { kit, uni, user } = await setup();
  assert.equal((await submitVerification(kit.c, user.id, [await png()])).ok === false, true); // بدون پروفایل
  await updateMe(kit.c, user.id, profileBody(uni));

  const fake = await submitVerification(kit.c, user.id, [Buffer.from("<?php echo 1; ?>" + "x".repeat(100))]);
  assert.equal(fake.ok === false && fake.code, "IMAGE_INVALID");
  const poly = await submitVerification(kit.c, user.id, [Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("not really a jpeg")])]);
  assert.equal(poly.ok === false && poly.code, "IMAGE_INVALID");
  assert.equal(kit.storage.objects.size, 0);

  const sub = await submitVerification(kit.c, user.id, [await png()]);
  assert.equal(sub.ok, true);
  assert.equal(kit.storage.objects.size, 1);
  const [key, obj] = [...kit.storage.objects.entries()][0]!;
  assert.match(key, /^verification\/[0-9a-f-]+\/[0-9a-f-]+\.jpg$/);
  assert.equal(obj.body[0], 0xff); // دوباره‌رمزگذاری‌شده به JPEG
  assert.equal(obj.contentType, "image/jpeg");
  assert.equal((await submitVerification(kit.c, user.id, [await png()])).ok === false, true); // pending

  const locked = await updateMe(kit.c, user.id, profileBody(uni, { studentNumber: "999888777" }));
  assert.equal(locked.ok === false && locked.code, "PENDING_LOCKED");
  assert.equal((await updateMe(kit.c, user.id, profileBody(uni, { displayName: "علی محمدی" }))).ok, true); // نام آزاد است

  // نقش‌ها
  const student = await loginAs(kit, "09123330000");
  const subId = (sub as { submissionId: string }).submissionId;
  assert.equal((await decideVerification(kit.c, student.user, subId, "approve")).ok === false, true);
  const mod = await loginAs(kit, "09124440000", "moderator");
  assert.equal((await decideVerification(kit.c, mod.user, subId, "reject")).ok === false, true); // دلیل لازم
  assert.equal((await decideVerification(kit.c, mod.user, subId, "approve")).ok, true);
  assert.equal((await decideVerification(kit.c, mod.user, subId, "approve")).ok === false, true); // ALREADY_DECIDED
  assert.equal(kit.store.profiles.get(user.id)!.verificationState, "approved");
  assert.ok([...kit.store.documents.values()].every((d) => d.purgeAfter));
  assert.ok([...kit.store.audit].some((a) => a.action === "verification.approve" && a.actorId === mod.user.id));

  // تغییر شماره پس از تأیید ⇒ احراز دوباره
  const reset = await updateMe(kit.c, user.id, profileBody(uni, { studentNumber: "999888777" }));
  assert.equal(reset.ok && reset.me.verification.state, "not_submitted");
});

test("احراز: URL سند فقط برای ناظر و با ثبت ممیزی؛ پاک‌سازی پس از مهلت", async () => {
  const { kit, uni, user } = await setup();
  await updateMe(kit.c, user.id, profileBody(uni));
  await submitVerification(kit.c, user.id, [await png()]);
  const doc = [...kit.store.documents.values()][0]!;
  const student = await loginAs(kit, "09125550000");
  assert.equal((await getDocumentUrlForReviewer(kit.c, student.user, doc.id)).ok, false);
  assert.equal(kit.store.audit.length, 0);
  const admin = await loginAs(kit, "09126660000", "admin");
  const r = await getDocumentUrlForReviewer(kit.c, admin.user, doc.id);
  assert.equal(r.ok, true);
  assert.equal(kit.store.audit.filter((a) => a.action === "verification.document.view").length, 1);

  const sid = doc.submissionId;
  await decideVerification(kit.c, admin.user, sid, "approve");
  assert.equal((await runCleanup(kit.c)).documents, 0); // هنوز در مهلت
  kit.clock.advance(31 * 86_400_000);
  const res = await runCleanup(kit.c);
  assert.equal(res.documents, 1);
  assert.equal(kit.storage.objects.size, 0);
  assert.equal(kit.store.documents.size, 0);
});

test("احراز: دو ارسال هم‌زمان ⇒ فقط یک pending و بدون فایل یتیم", async () => {
  const { kit, uni, user } = await setup();
  await updateMe(kit.c, user.id, profileBody(uni));
  const img = await png();
  const rs = await Promise.all([1, 2, 3].map(() => submitVerification(kit.c, user.id, [img])));
  assert.equal(rs.filter((r) => r.ok).length, 1);
  assert.equal(kit.store.submissions.size, 1);
  assert.equal(kit.storage.objects.size, 1);
});

// ---------- مسیرهای HTTP ----------
test("HTTP: جریان کامل OTP → کوکی امن → /api/me → خروج", async () => {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const phone = "09127770000";

  const r1 = await reqRoute.POST(post("/api/auth/otp/request", { phone }, undefined, { "x-forwarded-for": "9.9.9.9" }));
  assert.equal(r1.status, 202);
  const code = kit.sms.outbox[0]!.code;
  const r2 = await verifyRoute.POST(post("/api/auth/otp/verify", { phone, code }, undefined, { "x-forwarded-for": "9.9.9.9" }));
  assert.equal(r2.status, 200);
  const setCookie = r2.headers.get("set-cookie")!;
  assert.match(setCookie, /^hs_session=[A-Za-z0-9_-]{43};/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//);
  const body = await r2.json();
  assert.equal(body.needsOnboarding, true);
  assert.equal(JSON.stringify(body).includes(setCookie.split(";")[0]!.split("=")[1]!), false);
  const cookie = setCookie.split(";")[0]!;

  assert.equal((await meRoute.GET(new Request(ORIGIN + "/api/me"))).status, 401);
  const me = await meRoute.GET(new Request(ORIGIN + "/api/me", { headers: { cookie } }));
  assert.equal(me.status, 200);
  const patched = await meRoute.PATCH(new Request(ORIGIN + "/api/me", { method: "PATCH", headers: { cookie, origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify(profileBody(uni)) }));
  assert.equal(patched.status, 200);
  const txt = await patched.text();
  assert.equal(txt.includes("phone"), false);
  assert.equal(txt.includes("400123456"), false);

  const out = await logoutRoute.POST(post("/api/auth/logout", {}, cookie));
  assert.equal(out.status, 200);
  assert.match(out.headers.get("set-cookie")!, /Max-Age=0|Expires=Thu, 01 Jan 1970/i);
  assert.equal((await meRoute.GET(new Request(ORIGIN + "/api/me", { headers: { cookie } }))).status, 401);
});

test("HTTP: CSRF، کد اشتباه عمومی، بدنه‌ی خراب، کلید cron", async () => {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const evil = new Request(ORIGIN + "/api/auth/otp/request", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ phone: "09121112222" }) });
  assert.equal((await reqRoute.POST(evil)).status, 403);
  const noOrigin = new Request(ORIGIN + "/api/auth/otp/request", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal((await reqRoute.POST(noOrigin)).status, 403);
  assert.equal(kit.sms.outbox.length, 0);

  const wrong = await verifyRoute.POST(post("/api/auth/otp/verify", { phone: "09121112222", code: "123456" }));
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).error.code, "INVALID_CODE");
  const bad = await reqRoute.POST(new Request(ORIGIN + "/api/auth/otp/request", { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: "{not json" }));
  assert.ok(bad.status === 400 || bad.status === 422);
  const huge = await reqRoute.POST(post("/api/auth/otp/request", { phone: "0".repeat(40_000) }));
  assert.ok(huge.status >= 400 && huge.status < 500);

  assert.equal((await cronRoute.GET(new Request(ORIGIN + "/api/cron/cleanup"))).status, 401);
  assert.equal((await cronRoute.GET(new Request(ORIGIN + "/api/cron/cleanup", { headers: { authorization: "Bearer nope" } }))).status, 401);
  assert.equal((await cronRoute.GET(new Request(ORIGIN + "/api/cron/cleanup", { headers: { authorization: "Bearer cron-secret-value" } }))).status, 200);
});

test("HTTP: آپلود multipart، سقف حجم، نوع محتوا، مجوز", async () => {
  const { kit, uni, cookie } = await setup("09128880000");
  const upload = (parts: Array<[string, Blob, string]>, c: string | null = cookie) => {
    const fd = new FormData();
    for (const [n, b, f] of parts) fd.append(n, b, f);
    return new Request(ORIGIN + "/api/verification", { method: "POST", headers: { origin: ORIGIN, ...(c ? { cookie: c } : {}) }, body: fd });
  };
  const img = new Blob([new Uint8Array(await png())], { type: "image/png" });
  assert.equal((await verRoute.POST(upload([["card", img, "c.png"]], null))).status, 401);
  assert.equal((await verRoute.POST(upload([["card", img, "c.png"]]))).status, 409); // PROFILE_REQUIRED

  await meRoute.PATCH(new Request(ORIGIN + "/api/me", { method: "PATCH", headers: { cookie, origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify(profileBody(uni)) }));
  const text = new Blob(["hello"], { type: "image/jpeg" });
  assert.equal((await verRoute.POST(upload([["card", text, "x.jpg"]]))).status, 400);
  assert.equal((await verRoute.POST(upload([]))).status, 400);
  assert.equal((await verRoute.POST(post("/api/verification", {}, cookie))).status, 415);
  const big = new Blob([new Uint8Array(4 * 1024 * 1024 + 10)], { type: "image/jpeg" });
  assert.equal((await verRoute.POST(upload([["card", big, "b.jpg"]]))).status, 413);

  const good = await verRoute.POST(upload([["card", img, "c.png"]]));
  assert.equal(good.status, 201);
  const st = await (await verRoute.GET(new Request(ORIGIN + "/api/verification", { headers: { cookie } }))).json();
  assert.equal(st.verification.state, "pending");
  assert.equal(JSON.stringify(st).includes("verification/"), false);
  assert.equal((await verRoute.POST(upload([["card", img, "c.png"]]))).status, 409);
  void kit;
});

test("HTTP: فهرست دانشگاه‌ها فقط فعال‌ها و بدون فیلد اضافه", async () => {
  const kit = makeKit();
  setContainerForTests(kit.c);
  await seedUniversity(kit, "دانشگاه تهران");
  await seedUniversity(kit, "دانشگاه غیرفعال", false);
  const res = await uniRoute.GET(new Request(ORIGIN + "/api/universities"));
  const j = await res.json();
  assert.deepEqual(j.universities.map((u: { name: string }) => u.name), ["دانشگاه تهران"]);
  assert.deepEqual(Object.keys(j.universities[0]).sort(), ["city", "id", "name"]);
});

test("کمکی‌های HTTP: Sec-Fetch-Site، IP کلاینت", () => {
  const mk = (h: Record<string, string>, method = "POST") => new Request(ORIGIN + "/x", { method, headers: h });
  assert.equal(isSameOriginRequest(mk({ "sec-fetch-site": "same-origin" }), ORIGIN), true);
  assert.equal(isSameOriginRequest(mk({ "sec-fetch-site": "cross-site" }), ORIGIN), false);
  assert.equal(isSameOriginRequest(mk({ origin: "null" }), ORIGIN), false);
  assert.equal(isSameOriginRequest(mk({}, "GET"), ORIGIN), true);
  assert.equal(typeof getClientIp(mk({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" })), "string");
});
void uniqueIp;
export type { TestKit };
