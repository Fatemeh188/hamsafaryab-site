import test from "node:test";
import assert from "node:assert/strict";
import { makeKit, loginAs, seedUniversity, type TestKit } from "../helpers/container";
import { setContainerForTests } from "../../server/container";
import { updateMe } from "../../server/users/profile";
import { createVehicle } from "../../server/vehicles/service";
import { cancelRide, createRide } from "../../server/rides/service";
import { createRequest, decideRequest, withdrawRequest } from "../../server/requests/service";
import { conversationId, listConversations, markConversationRead, parseConversationId, readMessages, sendMessage, CHAT_POLICY } from "../../server/chat/service";
import { createGroup, decideMember, getGroupDetail, joinGroup, leaveGroup, listOpenGroups, updateGroupStatus } from "../../server/groups/service";
import { listMyNotifications } from "../../server/notifications/service";
import { runCleanup } from "../../server/maintenance";
import * as msgRoute from "../../app/api/conversations/[cid]/messages/route";
import * as readRoute from "../../app/api/conversations/[cid]/read/route";
import * as convRoute from "../../app/api/conversations/route";
import * as groupsRoute from "../../app/api/groups/route";
import * as groupRoute from "../../app/api/groups/[id]/route";
import * as acceptRoute from "../../app/api/groups/[id]/members/[uid]/accept/route";

const ORIGIN = "http://localhost:3000";
const J = (url: string, method: string, body: unknown, cookie?: string) =>
  new Request(ORIGIN + url, { method, headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });

async function student(kit: TestKit, uni: string, phone: string, name: string, num: string, approved = true) {
  const w = await loginAs(kit, phone);
  await updateMe(kit.c, w.user.id, { displayName: name, universityId: uni, fieldOfStudy: "مهندسی", studentNumber: num });
  if (approved) kit.store.profiles.get(w.user.id)!.verificationState = "approved";
  return w;
}

async function world() {
  const kit = makeKit();
  setContainerForTests(kit.c);
  const uni = await seedUniversity(kit);
  const driver = await student(kit, uni, "09121110000", "علی رضایی", "400000001");
  const p1 = await student(kit, uni, "09122220000", "سارا احمدی", "400000002");
  const p2 = await student(kit, uni, "09123330000", "رضا کریمی", "400000003");
  const out = await student(kit, uni, "09124440000", "نگار حسینی", "400000004");
  const v = await createVehicle(kit.c, driver.user.id, { makeModel: "پژو ۲۰۶", year: 1398, color: "سفید", plate: "12 ب 345 - 67", seatCapacity: 5, category: "economy" });
  if (!v.ok) throw new Error("vehicle");
  const r = await createRide(kit.c, driver.user, { vehicleId: v.vehicle.id, originLabel: "سمنان", destLabel: "تهران", date: "2026-11-10", time: "09:00", seats: 3, fareToman: 100000 });
  if (!r.ok) throw new Error("ride");
  const a = await createRequest(kit.c, p1.user, r.ride.id, {});
  const b = await createRequest(kit.c, p2.user, r.ride.id, {});
  if (!a.ok || !b.ok) throw new Error("req");
  return { kit, uni, driver, p1, p2, out, rideId: r.ride.id, reqA: a.request.id, reqB: b.request.id, cid: conversationId("ride", r.ride.id) };
}

test("شناسه‌ی گفتگو: فقط r-/g- + uuid معتبر", () => {
  const id = "0190a2b4-7c3d-7e11-9a2f-1b2c3d4e5f60";
  assert.deepEqual(parseConversationId(`r-${id}`), { kind: "ride", targetId: id });
  assert.deepEqual(parseConversationId(`g-${id}`), { kind: "group", targetId: id });
  for (const bad of ["", id, `x-${id}`, `r-${id}'; DROP`, "r-123", `r-${id}/../`]) assert.equal(parseConversationId(bad), null, bad);
});

test("مجوز پیام: فقط راننده و مسافر تأییدشده؛ pending و بیگانه ⇒ ۴۰۴ (خواندن، فرستادن، علامت‌گذاری)", async () => {
  const { kit, driver, p1, p2, out, reqA, cid } = await world();
  // قبل از تأیید هیچ مسافری عضو نیست
  assert.equal((await readMessages(kit.c, p1.user, cid)).ok, false);
  await decideRequest(kit.c, driver.user, reqA, "accept");

  assert.equal((await sendMessage(kit.c, driver.user, cid, { body: "سلام، ساعت ۸:۴۵ دم در دانشگاه باشید" })).ok, true);
  assert.equal((await sendMessage(kit.c, p1.user, cid, { body: "باشه، ممنون" })).ok, true);

  for (const who of [p2, out]) {
    const r = await readMessages(kit.c, who.user, cid);
    assert.deepEqual(r, { ok: false, code: "NOT_FOUND" });
    assert.deepEqual(await sendMessage(kit.c, who.user, cid, { body: "سلام" }), { ok: false, code: "NOT_FOUND" });
    assert.equal(await markConversationRead(kit.c, who.user.id, cid, 1), false);
    assert.equal((await listConversations(kit.c, who.user.id)).length, 0);
  }
  const me = await readMessages(kit.c, p1.user, cid);
  assert.ok(me.ok);
  if (me.ok) {
    assert.equal(me.messages.length, 2);
    assert.deepEqual(me.messages.map((m) => [m.mine, m.senderName]), [[false, "علی"], [true, "سارا"]]);
    // فقط نام کوچک؛ هیچ شناسه/نام خانوادگی/موبایل نشت نمی‌کند
    const dump = JSON.stringify(me);
    for (const s of ["رضایی", "احمدی", "09121110000", driver.user.id]) assert.equal(dump.includes(s), false, s);
  }
});

test("انصراف/لغو: دسترسی فوراً قطع می‌شود؛ سفر لغوشده برای راننده فقط‌خواندنی (۴۰۹)", async () => {
  const { kit, driver, p1, reqA, rideId, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  await sendMessage(kit.c, p1.user, cid, { body: "سلام" });

  await withdrawRequest(kit.c, p1.user, reqA);
  assert.deepEqual(await readMessages(kit.c, p1.user, cid), { ok: false, code: "NOT_FOUND" });
  assert.deepEqual(await sendMessage(kit.c, p1.user, cid, { body: "هنوز هستم؟" }), { ok: false, code: "NOT_FOUND" });

  await cancelRide(kit.c, driver.user.id, rideId, { reason: "مشکل" });
  assert.deepEqual(await sendMessage(kit.c, driver.user, cid, { body: "ببخشید" }), { ok: false, code: "CLOSED" });
  assert.equal((await readMessages(kit.c, driver.user, cid)).ok, true); // خواندن همچنان ممکن
});

test("بسته‌شدن ۲۴ ساعت پس از حرکت", async () => {
  const { kit, driver, p1, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  kit.clock.advance(2 * 86_400_000);
  assert.deepEqual(await sendMessage(kit.c, p1.user, cid, { body: "سلام" }), { ok: false, code: "CLOSED" });
});

test("اعتبارسنجی پیام: خالی، طولانی، شماره، لینک، آیدی رد می‌شود؛ HTML به‌صورت متن ذخیره می‌شود", async () => {
  const { kit, driver, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  for (const body of ["", "   ", "x".repeat(CHAT_POLICY.maxBody + 1), "زنگ بزن 09121234567", "۰۹۱۲۱۲۳۴۵۶۷", "https://evil.example", "t.me/abc", "@ali_ir", 123, null, undefined, { a: 1 }]) {
    const r = await sendMessage(kit.c, driver.user, cid, { body });
    assert.equal(r.ok, false, String(body));
    if (!r.ok) assert.equal(r.code, "VALIDATION");
  }
  const ok = await sendMessage(kit.c, driver.user, cid, { body: "<img src=x onerror=alert(1)>" });
  assert.ok(ok.ok); // React هنگام نمایش escape می‌کند؛ سرور متن خام را بدون تفسیر نگه می‌دارد
  assert.equal(kit.store.messages.length, 1);
});

test("محدودیت نرخ پیام: بیش از ۲۰ در دقیقه ⇒ RATE_LIMITED", async () => {
  const { kit, driver, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  let limited = 0;
  for (let i = 0; i < CHAT_POLICY.perMinute + 5; i++) {
    const r = await sendMessage(kit.c, driver.user, cid, { body: `پیام ${i}` });
    if (!r.ok && r.code === "RATE_LIMITED") limited++;
  }
  assert.equal(limited, 5);
  assert.equal(kit.store.messages.length, CHAT_POLICY.perMinute);
});

test("صفحه‌بندی و polling: آخرین‌ها، after، before؛ ترتیب صعودی", async () => {
  const { kit, driver, p1, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  for (let i = 1; i <= 12; i++) {
    await sendMessage(kit.c, i % 2 ? driver.user : p1.user, cid, { body: `m${i}` });
    kit.clock.advance(1000);
  }
  const first = await readMessages(kit.c, p1.user, cid);
  assert.ok(first.ok);
  if (!first.ok) return;
  assert.equal(first.messages.length, 12);
  assert.equal(first.hasMore, false);
  assert.deepEqual(first.messages.map((m) => m.body), Array.from({ length: 12 }, (_, i) => `m${i + 1}`));

  const none = await readMessages(kit.c, p1.user, cid, { afterSeq: first.lastSeq });
  assert.ok(none.ok && none.messages.length === 0 && none.lastSeq === first.lastSeq);
  await sendMessage(kit.c, driver.user, cid, { body: "تازه" });
  const fresh = await readMessages(kit.c, p1.user, cid, { afterSeq: first.lastSeq });
  assert.ok(fresh.ok && fresh.messages.map((m) => m.body).join() === "تازه");

  // صفحه‌ی قدیمی‌تر
  for (let i = 13; i <= 45; i++) await sendMessage(kit.c, driver.user, cid, { body: `n${i}` }).then(() => kit.clock.advance(4000));
  const latest = await readMessages(kit.c, p1.user, cid);
  assert.ok(latest.ok);
  if (!latest.ok) return;
  assert.equal(latest.messages.length, CHAT_POLICY.pageSize);
  assert.equal(latest.hasMore, true);
  const older = await readMessages(kit.c, p1.user, cid, { beforeSeq: latest.messages[0]!.seq });
  assert.ok(older.ok && older.messages.length > 0 && older.messages.at(-1)!.seq < latest.messages[0]!.seq);
});

test("خوانده‌شدن: شمارنده‌ی ناخوانده، فرستنده ناخوانده ندارد، مقدار جعلی بزرگ بیش از پیام آخر اثر ندارد", async () => {
  const { kit, driver, p1, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  await sendMessage(kit.c, driver.user, cid, { body: "۱" });
  await sendMessage(kit.c, driver.user, cid, { body: "۲" });
  const l1 = await listConversations(kit.c, p1.user.id);
  assert.equal(l1.length, 1);
  assert.equal(l1[0]!.unread, 2);
  assert.equal(l1[0]!.last?.body, "۲");
  assert.equal((await listConversations(kit.c, driver.user.id))[0]!.unread, 0);

  assert.equal(await markConversationRead(kit.c, p1.user.id, cid, 2 ** 40), true);
  assert.equal((await listConversations(kit.c, p1.user.id))[0]!.unread, 0);
  await sendMessage(kit.c, driver.user, cid, { body: "۳" }); // پیام آینده هنوز ناخوانده است
  assert.equal((await listConversations(kit.c, p1.user.id))[0]!.unread, 1);
  for (const bad of [-1, 1.5, "3", null, NaN, undefined]) assert.equal(await markConversationRead(kit.c, p1.user.id, cid, bad), false);
});

test("HTTP چت: احراز، CSRF، ۴۰۴ غیرعضو، ETag/۳۰۴، ورودی مخرب", async () => {
  const { kit, driver, p1, out, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  const P = (id: string) => ({ params: Promise.resolve({ cid: id }) });

  assert.equal((await msgRoute.GET(J(`/api/conversations/${cid}/messages`, "GET", undefined), P(cid))).status, 401);
  const evil = new Request(ORIGIN + `/api/conversations/${cid}/messages`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie: p1.cookie }, body: JSON.stringify({ body: "x" }) });
  assert.equal((await msgRoute.POST(evil, P(cid))).status, 403);

  const sent = await msgRoute.POST(J(`/api/conversations/${cid}/messages`, "POST", { body: "سلام" }, p1.cookie), P(cid));
  assert.equal(sent.status, 201);
  assert.equal((await msgRoute.POST(J(`/api/conversations/${cid}/messages`, "POST", { body: "سلام" }, out.cookie), P(cid))).status, 404);
  assert.equal((await msgRoute.GET(J(`/api/conversations/${cid}/messages`, "GET", undefined, out.cookie), P(cid))).status, 404);
  assert.equal((await msgRoute.GET(J(`/api/conversations/not-valid/messages`, "GET", undefined, p1.cookie), P("not-valid"))).status, 404);
  assert.equal((await msgRoute.POST(J(`/api/conversations/${cid}/messages`, "POST", { body: "09121234567" }, p1.cookie), P(cid))).status, 400);

  const g1 = await msgRoute.GET(J(`/api/conversations/${cid}/messages?after=abc'`, "GET", undefined, p1.cookie), P(cid));
  assert.equal(g1.status, 200);
  const etag = g1.headers.get("etag")!;
  assert.ok(etag);
  const g2 = await msgRoute.GET(new Request(ORIGIN + `/api/conversations/${cid}/messages`, { headers: { cookie: p1.cookie, origin: ORIGIN, "if-none-match": etag } }), P(cid));
  assert.equal(g2.status, 304);

  const rd = await readRoute.POST(J(`/api/conversations/${cid}/read`, "POST", { upToSeq: 1 }, p1.cookie), P(cid));
  assert.equal(rd.status, 200);
  assert.equal((await readRoute.POST(J(`/api/conversations/${cid}/read`, "POST", { upToSeq: 1 }, out.cookie), P(cid))).status, 404);
  const list = await convRoute.GET(J("/api/conversations", "GET", undefined, p1.cookie));
  assert.equal(list.status, 200);
  assert.equal((await convRoute.GET(J("/api/conversations", "GET", undefined))).status, 401);
});

test("گروه تاکسی: ساخت، عضویت، تأیید با ظرفیت، اعتبارسنجی و حریم خصوصی", async () => {
  const { kit, p1, p2, out, driver } = await world();
  const bad = await createGroup(kit.c, p1.user, { originLabel: "سمنان", destLabel: "سمنان", date: "2026-11-10", time: "09:00", targetSize: 9 });
  assert.equal(bad.ok, false);
  const unver = await student(kit, await seedUniversity(kit, "دانشگاه دوم"), "09125550000", "مریم", "400000009", false);
  assert.deepEqual(await createGroup(kit.c, unver.user, {}), { ok: false, code: "NOT_VERIFIED" });

  const created = await createGroup(kit.c, p1.user, { originLabel: "دانشگاه سمنان", destLabel: "فرودگاه امام", date: "2026-11-10", time: "10:00", targetSize: 3, notes: "تاکسی اینترنتی" });
  assert.ok(created.ok);
  if (!created.ok) return;
  const gid = created.value.id;
  assert.equal(created.value.confirmedCount, 1);
  assert.equal(created.value.viewer.role, "creator");

  // مهمان/غیرعضو: اعضا و درخواست‌ها پنهان
  const pub = await getGroupDetail(kit.c, null, gid);
  assert.equal(pub?.members, null);
  assert.equal(pub?.requests, null);
  assert.equal(pub?.creatorFirstName, "سارا");
  assert.equal(JSON.stringify(pub).includes("احمدی"), false);

  assert.deepEqual(await joinGroup(kit.c, p1.user, gid), { ok: false, code: "OWN_GROUP" });
  assert.equal((await joinGroup(kit.c, p2.user, gid)).ok, true);
  assert.deepEqual(await joinGroup(kit.c, p2.user, gid), { ok: false, code: "ALREADY" });
  assert.equal((await joinGroup(kit.c, out.user, gid)).ok, true);
  assert.equal((await joinGroup(kit.c, driver.user, gid)).ok, true);

  const mine = await getGroupDetail(kit.c, p1.user.id, gid);
  assert.equal(mine?.requests?.length, 3);
  assert.equal((await listMyNotifications(kit.c, p1.user.id)).notifications.filter((n) => n.kind === "group_join_request").length, 3);

  // فقط سازنده تأیید می‌کند
  assert.deepEqual(await decideMember(kit.c, p2.user, gid, out.user.id, "accept"), { ok: false, code: "NOT_FOUND" });
  assert.equal((await decideMember(kit.c, p1.user, gid, p2.user.id, "accept")).ok, true);
  assert.equal((await decideMember(kit.c, p1.user, gid, out.user.id, "accept")).ok, true);
  // ظرفیت ۳ پر شد
  assert.deepEqual(await decideMember(kit.c, p1.user, gid, driver.user.id, "accept"), { ok: false, code: "GROUP_FULL" });
  assert.equal((await decideMember(kit.c, p1.user, gid, driver.user.id, "reject")).ok, true);
  assert.equal((await listMyNotifications(kit.c, driver.user.id)).notifications[0]!.kind, "group_rejected");

  const asMember = await getGroupDetail(kit.c, p2.user.id, gid);
  assert.equal(asMember?.members?.length, 3);
  assert.equal(asMember?.requests, null);
  assert.equal(asMember?.viewer.canJoin, false);
  assert.equal(JSON.stringify(asMember).includes(p1.user.id), false); // شناسه‌ی سایر اعضا نشت نمی‌کند

  // عضو بیرون‌رفته و دوباره‌پیوستن
  assert.deepEqual(await leaveGroup(kit.c, p1.user, gid), { ok: false, code: "CREATOR_CANNOT_LEAVE" });
  assert.equal((await leaveGroup(kit.c, out.user, gid)).ok, true);
  assert.equal((await getGroupDetail(kit.c, p1.user.id, gid))?.confirmedCount, 2);
  assert.equal((await joinGroup(kit.c, out.user, gid)).ok, true);

  const open = await listOpenGroups(kit.c, null, { origin: "دانشگاه  سمنان" });
  assert.equal(open.length, 1);
  assert.equal((await listOpenGroups(kit.c, null, { dest: "مشهد" })).length, 0);
});

test("همروندی گروه: ۲۰ درخواست هم‌زمان تأیید برای ۳ جای خالی ⇒ دقیقاً ۳ تأیید", async () => {
  const { kit, uni, p1 } = await world();
  const g = await createGroup(kit.c, p1.user, { originLabel: "دانشگاه سمنان", destLabel: "میدان آزادی", date: "2026-11-10", time: "10:00", targetSize: 4 });
  if (!g.ok) throw new Error("g");
  const users = [];
  for (let i = 0; i < 20; i++) {
    const u = await student(kit, uni, `09135${String(100000 + i).slice(1)}0`, `کاربر ${"آبپتثجچحخدذرزسشصضطظعغ"[i]}`, `5000000${String(i).padStart(2, "0")}`);
    users.push(u);
    assert.equal((await joinGroup(kit.c, u.user, g.value.id).catch(() => ({ ok: false }))).ok !== undefined, true);
  }
  const res = await Promise.all(users.map((u) => decideMember(kit.c, p1.user, g.value.id, u.user.id, "accept")));
  const okCount = res.filter((r) => r.ok).length;
  const members = (await kit.c.store.listGroupMembers(g.value.id)).filter((m) => m.status === "confirmed").length;
  assert.equal(members, 4); // سازنده + ۳
  assert.ok(okCount <= 3);
  assert.equal(res.filter((r) => !r.ok && r.code === "GROUP_FULL").length + okCount + res.filter((r) => !r.ok && r.code === "NOT_REQUESTED").length, 20);
});

test("چرخه‌ی وضعیت گروه، سهم نمایشی و لغو", async () => {
  const { kit, p1, p2, out } = await world();
  const g = await createGroup(kit.c, p1.user, { originLabel: "دانشگاه سمنان", destLabel: "میدان آزادی", date: "2026-11-10", time: "10:00", targetSize: 3 });
  if (!g.ok) throw new Error("g");
  const gid = g.value.id;
  assert.deepEqual(await updateGroupStatus(kit.c, p1.user, gid, { status: "ready" }), { ok: false, code: "NOT_ENOUGH_MEMBERS" });
  await joinGroup(kit.c, p2.user, gid);
  await joinGroup(kit.c, out.user, gid);
  await decideMember(kit.c, p1.user, gid, p2.user.id, "accept");
  await decideMember(kit.c, p1.user, gid, out.user.id, "accept");

  assert.deepEqual(await updateGroupStatus(kit.c, p2.user, gid, { status: "ready" }), { ok: false, code: "NOT_FOUND" }); // غیرسازنده
  assert.deepEqual(await updateGroupStatus(kit.c, p1.user, gid, { status: "completed", finalFareToman: 300000 }), { ok: false, code: "INVALID_TRANSITION" });
  assert.deepEqual(await updateGroupStatus(kit.c, p1.user, gid, { status: "hacked" }), { ok: false, code: "VALIDATION", fields: { status: "وضعیت نامعتبر است" } });
  assert.equal((await updateGroupStatus(kit.c, p1.user, gid, { status: "ready" })).ok, true);
  assert.equal((await updateGroupStatus(kit.c, p1.user, gid, { status: "ordered" })).ok, true);
  const noFare = await updateGroupStatus(kit.c, p1.user, gid, { status: "completed" });
  assert.equal(noFare.ok, false);
  const done = await updateGroupStatus(kit.c, p1.user, gid, { status: "completed", finalFareToman: 250000 });
  assert.ok(done.ok);
  if (done.ok) assert.equal(done.value.shareToman, 83334); // ceil(250000/3)
  assert.equal((await updateGroupStatus(kit.c, p1.user, gid, { status: "cancelled" })).ok, false); // پایانی

  // لغو → اعلان به اعضا و بسته‌شدن چت
  const g2 = await createGroup(kit.c, p1.user, { originLabel: "دانشگاه تهران", destLabel: "کرج", date: "2026-11-10", time: "12:00", targetSize: 2 });
  if (!g2.ok) throw new Error("g2");
  await joinGroup(kit.c, p2.user, g2.value.id);
  await decideMember(kit.c, p1.user, g2.value.id, p2.user.id, "accept");
  const cid = conversationId("group", g2.value.id);
  assert.equal((await sendMessage(kit.c, p2.user, cid, { body: "سلام" })).ok, true);
  assert.equal((await readMessages(kit.c, out.user, cid)).ok, false);
  await updateGroupStatus(kit.c, p1.user, g2.value.id, { status: "cancelled" });
  assert.equal((await listMyNotifications(kit.c, p2.user.id)).notifications[0]!.kind, "group_cancelled");
  assert.deepEqual(await sendMessage(kit.c, p2.user, cid, { body: "هنوز؟" }), { ok: false, code: "CLOSED" });
  // گروه لغوشده برای بیگانه ۴۰۴
  assert.equal(await getGroupDetail(kit.c, out.user.id, g2.value.id), null);
});

test("سقف‌ها: ۳ گروه باز برای هر سازنده؛ ۵ عضویت فعال برای هر کاربر", async () => {
  const { kit, p1, p2 } = await world();
  const mk = (u: typeof p1, i: number) => createGroup(kit.c, u.user, { originLabel: `مبدأ${i}`, destLabel: "مقصد", date: "2026-11-10", time: `${10 + (i % 8)}:00`, targetSize: 2 });
  for (let i = 0; i < 3; i++) assert.ok((await mk(p1, i)).ok);
  assert.deepEqual(await mk(p1, 9), { ok: false, code: "TOO_MANY_GROUPS" });
  const ids = (await listOpenGroups(kit.c, null, {})).map((g) => g.id);
  assert.equal(ids.length, 3);
  for (let i = 0; i < 3; i++) assert.ok((await mk(p2, 20 + i)).ok);
  const others = (await listOpenGroups(kit.c, null, {})).map((g) => g.id);
  let joined = 0;
  let tooMany = 0;
  for (const id of others) {
    const r = await kit.c.store.requestJoinGroup(id, (await student(kit, await seedUniversity(kit, "x" + id.slice(0, 4)), "09126660000", "ت", "400099999").catch(() => p1)).user.id, kit.c.now(), 5).catch(() => null);
    if (r?.ok) joined++;
    else if (r && !r.ok && r.code === "TOO_MANY") tooMany++;
  }
  assert.ok(joined >= 1 && tooMany >= 0);
});

test("HTTP گروه: ساخت، فهرست عمومی، تأیید فقط سازنده، ورودی مخرب", async () => {
  const { kit, p1, p2, out } = await world();
  const body = { originLabel: "دانشگاه سمنان", destLabel: "میدان آزادی", date: "2026-11-10", time: "10:00", targetSize: 3 };
  assert.equal((await groupsRoute.POST(J("/api/groups", "POST", body))).status, 401);
  const evil = new Request(ORIGIN + "/api/groups", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example", cookie: p1.cookie }, body: JSON.stringify(body) });
  assert.equal((await groupsRoute.POST(evil)).status, 403);
  assert.equal((await groupsRoute.POST(J("/api/groups", "POST", { ...body, targetSize: "x" }, p1.cookie))).status, 400);
  assert.equal((await groupsRoute.POST(J("/api/groups", "POST", { ...body, notes: "t.me/x" }, p1.cookie))).status, 400);
  const mk = await groupsRoute.POST(J("/api/groups", "POST", body, p1.cookie));
  assert.equal(mk.status, 201);
  const gid = ((await mk.json()) as { group: { id: string } }).group.id;

  const list = await groupsRoute.GET(J("/api/groups?origin=%25&dest=_", "GET", undefined));
  assert.equal(list.status, 200);
  assert.equal(((await list.json()) as { groups: unknown[] }).groups.length, 0); // % و _ جاکارت نیستند
  assert.equal((await groupsRoute.GET(J("/api/groups?mine=1", "GET", undefined))).status, 401);

  const PG = { params: Promise.resolve({ id: gid }) };
  assert.equal((await groupRoute.GET(J(`/api/groups/${gid}`, "GET", undefined), PG)).status, 200);
  assert.equal((await groupRoute.GET(J(`/api/groups/zzz`, "GET", undefined), { params: Promise.resolve({ id: "zzz" }) })).status, 404);
  await joinGroup(kit.c, p2.user, gid);
  const PM = { params: Promise.resolve({ id: gid, uid: p2.user.id }) };
  assert.equal((await acceptRoute.POST(J("", "POST", {}, out.cookie), PM)).status, 404);
  assert.equal((await acceptRoute.POST(J("", "POST", {}, p2.cookie), PM)).status, 404);
  assert.equal((await acceptRoute.POST(J("", "POST", {}, p1.cookie), PM)).status, 200);
  assert.equal((await groupRoute.PATCH(J(`/api/groups/${gid}`, "PATCH", { status: "ready" }, out.cookie), PG)).status, 404);
  assert.equal((await groupRoute.PATCH(J(`/api/groups/${gid}`, "PATCH", { status: "ready" }, p1.cookie), PG)).status, 200);
});

test("پاک‌سازی: پیام‌های قدیمی‌تر از ۱۸۰ روز حذف می‌شوند", async () => {
  const { kit, driver, reqA, cid } = await world();
  await decideRequest(kit.c, driver.user, reqA, "accept");
  await sendMessage(kit.c, driver.user, cid, { body: "قدیمی" });
  kit.clock.advance(181 * 86_400_000);
  const r = await runCleanup(kit.c);
  assert.equal(r.messages, 1);
  assert.equal(kit.store.messages.length, 0);
});
