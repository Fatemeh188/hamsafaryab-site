import test from "node:test";
import assert from "node:assert/strict";
import { OTP_POLICY, requestOtp, verifyOtp } from "../../server/auth/otp";
import { SESSION_POLICY, authenticate, createSession, revokeAllForUser, revokeByToken } from "../../server/auth/session";
import { makeKit, uniqueIp, loginAs } from "../helpers/container";

const PHONE = "09123456789";

async function sendCode(kit: ReturnType<typeof makeKit>, phone = PHONE, ip = uniqueIp()) {
  const r = await requestOtp(kit.c, { phone, ip });
  return { r, ip, code: kit.sms.outbox[kit.sms.outbox.length - 1]?.code ?? "" };
}

test("OTP: ارسال، ذخیره‌ی HMAC (نه متن کد) و devCode فقط در محیط مجاز", async () => {
  const kit = makeKit();
  const { r, code } = await sendCode(kit);
  assert.equal(r.status, "sent");
  assert.match(code, /^\d{6}$/);
  assert.equal((r as { devCode?: string }).devCode, code); // test env: ماک فعال
  const ch = kit.store.challenges[0]!;
  assert.equal(JSON.stringify(ch).includes(code), false);
  assert.match(ch.codeHmac, /^[0-9a-f]{64}$/);
  assert.equal(ch.expiresAt.getTime() - ch.createdAt.getTime(), OTP_POLICY.ttlSec * 1000);
  assert.equal(JSON.stringify(kit.logs).includes(code), false);

  // شبیه production: ماک غیرفعال ⇒ devCode هرگز در پاسخ نیست (T2)
  const prod = makeKit({ appEnv: "production", mockSmsEnabled: false });
  const p = await requestOtp(prod.c, { phone: PHONE, ip: "1.1.1.1" });
  assert.equal(p.status, "sent");
  assert.equal("devCode" in p, false);
  const preview = makeKit({ appEnv: "preview", mockSmsEnabled: true });
  assert.equal("devCode" in (await requestOtp(preview.c, { phone: PHONE, ip: "1.1.1.2" })), true); // preview با اجازه‌ی صریح
});

test("OTP: ورود موفق کاربر جدید، سپس ورود دوباره همان کاربر", async () => {
  const kit = makeKit();
  const { code, ip } = await sendCode(kit);
  const v = await verifyOtp(kit.c, { phone: "۰۹۱۲۳۴۵۶۷۸۹", code: code.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]!), ip, userAgent: "UA" });
  assert.equal(v.status, "ok");
  if (v.status !== "ok") return;
  assert.equal(v.isNewUser, true);
  assert.equal(v.user.role, "student");
  // داده‌ی حساس: موبایل رمزنگاری‌شده و فقط hash قابل جستجو
  assert.equal(JSON.stringify(v.user).includes("9123456789"), false);
  assert.match(v.user.phoneHash, /^[0-9a-f]{64}$/);
  // توکن نشست خام ذخیره نمی‌شود
  const stored = [...kit.store.sessions.values()][0]!;
  assert.notEqual(stored.tokenHash, v.session.token);
  assert.equal(JSON.stringify(stored).includes(v.session.token), false);
  assert.equal(Buffer.from(v.session.token, "base64url").length, 32);

  kit.clock.advance(61_000);
  const again = await sendCode(kit);
  const v2 = await verifyOtp(kit.c, { phone: "+989123456789", code: again.code, ip: again.ip, userAgent: "UA" });
  assert.equal(v2.status, "ok");
  if (v2.status === "ok") {
    assert.equal(v2.isNewUser, false);
    assert.equal(v2.user.id, v.user.id);
    assert.notEqual(v2.session.token, v.session.token); // نشست تازه (چرخش پس از ورود)
  }
});

test("OTP: ۵ تلاش اشتباه قفل می‌کند؛ کد درست بعد از آن هم رد می‌شود (T1)", async () => {
  const kit = makeKit();
  const { code, ip } = await sendCode(kit);
  const wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < OTP_POLICY.maxAttempts; i++) {
    assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: wrong, ip, userAgent: "" })).status, "invalid");
  }
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code, ip, userAgent: "" })).status, "invalid");
  assert.equal(kit.store.users.size, 0);
});

test("OTP: انقضا (۲ دقیقه) و مصرف یک‌بار", async () => {
  const kit = makeKit();
  const a = await sendCode(kit);
  kit.clock.advance(OTP_POLICY.ttlSec * 1000 + 1000);
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: a.code, ip: a.ip, userAgent: "" })).status, "invalid");

  const b = await sendCode(kit);
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: b.code, ip: b.ip, userAgent: "" })).status, "ok");
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: b.code, ip: b.ip, userAgent: "" })).status, "invalid"); // replay
});

test("OTP: دو تأیید هم‌زمان با کد درست ⇒ فقط یکی موفق", async () => {
  const kit = makeKit();
  const { code, ip } = await sendCode(kit);
  const results = await Promise.all([1, 2, 3].map(() => verifyOtp(kit.c, { phone: PHONE, code, ip, userAgent: "" })));
  assert.equal(results.filter((r) => r.status === "ok").length, 1);
  assert.equal(kit.store.users.size, 1);
  assert.equal(kit.store.sessions.size, 1);
});

test("OTP: cooldown ۶۰ ثانیه؛ کد جدید کد قبلی را باطل می‌کند", async () => {
  const kit = makeKit();
  const first = await sendCode(kit);
  const blocked = await requestOtp(kit.c, { phone: PHONE, ip: first.ip });
  assert.equal(blocked.status, "rate_limited");
  if (blocked.status === "rate_limited") assert.ok(blocked.retryAfterSec > 0 && blocked.retryAfterSec <= 60);
  assert.equal(kit.sms.outbox.length, 1);

  kit.clock.advance(61_000);
  const second = await sendCode(kit, PHONE, first.ip);
  assert.equal(second.r.status, "sent");
  if (first.code !== second.code) {
    assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: first.code, ip: first.ip, userAgent: "" })).status, "invalid");
  }
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: second.code, ip: first.ip, userAgent: "" })).status, "ok");
});

test("OTP: سقف ساعتی هر شماره (۵) و جدایی شماره‌ها", async () => {
  const kit = makeKit();
  for (let i = 0; i < OTP_POLICY.requestsPerPhonePerHour; i++) {
    assert.equal((await sendCode(kit)).r.status, "sent", `send ${i}`);
    kit.clock.advance(61_000);
  }
  const over = await sendCode(kit);
  assert.equal(over.r.status, "rate_limited");
  assert.equal((await sendCode(kit, "09351234567")).r.status, "sent");
  kit.clock.advance(3600_000);
  assert.equal((await sendCode(kit)).r.status, "sent");
});

test("OTP: سقف ساعتی هر IP (۲۰) روی شماره‌های مختلف", async () => {
  const kit = makeKit();
  const ip = "5.5.5.5";
  for (let i = 0; i < OTP_POLICY.requestsPerIpPerHour; i++) {
    const phone = `0912${String(1000000 + i)}`;
    assert.equal((await requestOtp(kit.c, { phone, ip })).status, "sent", String(i));
  }
  assert.equal((await requestOtp(kit.c, { phone: "09370000000", ip })).status, "rate_limited");
  assert.equal((await requestOtp(kit.c, { phone: "09370000000", ip: "6.6.6.6" })).status, "sent");
});

test("OTP: سقف تلاش تأیید (برای جلوگیری از brute-force)", async () => {
  const kit = makeKit();
  const ip = "7.7.7.7";
  let limited = 0;
  for (let i = 0; i < OTP_POLICY.verifyPerPhonePerHour + 3; i++) {
    const r = await verifyOtp(kit.c, { phone: PHONE, code: "123456", ip: `7.7.${i}.1`, userAgent: "" });
    if (r.status === "rate_limited") limited++;
  }
  assert.ok(limited >= 3);
  void ip;
});

test("OTP: شماره نامعتبر و پاسخ یکسان برای حساب موجود/ناموجود (ضد enumeration)", async () => {
  const kit = makeKit();
  for (const bad of ["", "123", "02112345678", "+14155552671", null, undefined, 9123456789, {}]) {
    assert.equal((await requestOtp(kit.c, { phone: bad, ip: uniqueIp() })).status, "invalid_phone", String(bad));
  }
  await loginAs(kit, PHONE);
  kit.clock.advance(61_000);
  const known = await requestOtp(kit.c, { phone: PHONE, ip: uniqueIp() });
  const unknown = await requestOtp(kit.c, { phone: "09351112233", ip: uniqueIp() });
  assert.deepEqual(Object.keys(known).sort(), Object.keys(unknown).sort());
  assert.equal(known.status, unknown.status);
  // تأیید با کد نامعتبر: همیشه همان نتیجه
  assert.equal((await verifyOtp(kit.c, { phone: "09359998877", code: "123456", ip: uniqueIp(), userAgent: "" })).status, "invalid");
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code: "12", ip: uniqueIp(), userAgent: "" })).status, "invalid");
});

test("OTP: خطای SMS ⇒ sms_failed و بدون افشای کد", async () => {
  const kit = makeKit();
  kit.sms.failNext = true;
  const r = await requestOtp(kit.c, { phone: PHONE, ip: uniqueIp() });
  assert.equal(r.status, "sms_failed");
  assert.equal("devCode" in r, false);
  assert.equal(JSON.stringify(kit.logs).includes("9123456789"), false);
});

test("OTP: حساب مسدود نشست نمی‌گیرد", async () => {
  const kit = makeKit();
  const { user } = await loginAs(kit, PHONE);
  kit.store.users.get(user.id)!.status = "suspended";
  kit.clock.advance(61_000);
  const { code, ip } = await sendCode(kit);
  const sessionsBefore = kit.store.sessions.size;
  assert.equal((await verifyOtp(kit.c, { phone: PHONE, code, ip, userAgent: "" })).status, "suspended");
  assert.equal(kit.store.sessions.size, sessionsBefore);
});

// ---------------- نشست ----------------
test("نشست: احراز، توکن نامعتبر، ابطال و ابطال همه", async () => {
  const kit = makeKit();
  const { user, token } = await loginAs(kit, PHONE);
  assert.equal((await authenticate(kit.c, token))?.user.id, user.id);
  for (const bad of [undefined, null, "", "short", "x".repeat(43), token + "a", token.slice(0, -1)]) {
    assert.equal(await authenticate(kit.c, bad as string), null, String(bad));
  }
  const s2 = await createSession(kit.c, { userId: user.id, userAgent: "ua", ip: "1.1.1.1" });
  await revokeByToken(kit.c, token);
  assert.equal(await authenticate(kit.c, token), null);
  assert.ok(await authenticate(kit.c, s2.token));
  await revokeAllForUser(kit.c, user.id);
  assert.equal(await authenticate(kit.c, s2.token), null);
});

test("نشست: انقضای لغزان (۳۰ روز)، سقف مطلق (۹۰ روز)، کاربر مسدود", async () => {
  const kit = makeKit();
  const { user, token } = await loginAs(kit, PHONE);
  const DAY = 86_400_000;
  kit.clock.advance(20 * DAY);
  assert.ok(await authenticate(kit.c, token)); // فعال و تمدید می‌شود
  kit.clock.advance(20 * DAY);
  assert.ok(await authenticate(kit.c, token)); // ۴۰ روز، اما تمدید شده
  kit.clock.advance(SESSION_POLICY.ttlDays * DAY + 1000);
  assert.equal(await authenticate(kit.c, token), null); // بدون استفاده منقضی شد

  const k2 = makeKit();
  const l2 = await loginAs(k2, PHONE);
  for (let i = 0; i < 4; i++) {
    k2.clock.advance(25 * DAY);
    const a = await authenticate(k2.c, l2.token);
    if (i < 3) assert.ok(a, `step ${i}`); // تا ۷۵ روز
    else assert.equal(a, null); // ۱۰۰ روز > سقف مطلق ۹۰
  }

  const k3 = makeKit();
  const l3 = await loginAs(k3, PHONE);
  k3.store.users.get(l3.user.id)!.status = "suspended";
  assert.equal(await authenticate(k3.c, l3.token), null);
  void user;
});
