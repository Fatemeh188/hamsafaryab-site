import { decryptField, encryptField } from "../crypto";
import { uuidv7 } from "../lib/uuid7";
import { todayJalali } from "../../lib/calendar";
import { isUuid } from "../../lib/validation";
import { RIDE_POLICY, validateCategory, validateColor, validateMakeModel, validatePlate, validateSeatCapacity, validateVehicleYear } from "../../lib/validation/rides";
import type { Container } from "../auth/context";
import type { VehicleRecord } from "../auth/ports";

/** نمای مالک. پلاک کامل فقط به خود مالک نشان داده می‌شود؛ در نمای سفر فقط دو رقم آخر می‌آید. */
export interface VehicleView {
  id: string;
  makeModel: string;
  year: number;
  color: string;
  plate: string;
  seatCapacity: number;
  category: VehicleRecord["category"];
}

function toView(c: Container, v: VehicleRecord): VehicleView {
  const raw = decryptField(v.plateEnc, c.secrets.fieldKey);
  const m = /^(\d{2})(\D)(\d{3})(\d{2})$/u.exec(raw);
  return { id: v.id, makeModel: v.makeModel, year: v.year, color: v.color, plate: m ? `${m[1]} ${m[2]} ${m[3]} - ${m[4]}` : raw, seatCapacity: v.seatCapacity, category: v.category };
}

export type VehicleResult =
  | { ok: true; vehicle: VehicleView }
  | { ok: false; code: "VALIDATION"; fields: Record<string, string> }
  | { ok: false; code: "LIMIT_REACHED" | "NOT_FOUND" | "HAS_UPCOMING_RIDES" };

export async function listVehicles(c: Container, userId: string): Promise<VehicleView[]> {
  return (await c.store.listVehicles(userId)).map((v) => toView(c, v));
}

const jy = (c: Container) => todayJalali(c.now()).jy;

export async function createVehicle(c: Container, userId: string, input: unknown): Promise<VehicleResult> {
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const mm = validateMakeModel(b.makeModel);
  const yr = validateVehicleYear(b.year, jy(c));
  const col = validateColor(b.color);
  const pl = validatePlate(b.plate);
  const cap = validateSeatCapacity(b.seatCapacity);
  const cat = validateCategory(b.category);
  if (!mm.ok) fields.makeModel = mm.error;
  if (!yr.ok) fields.year = yr.error;
  if (!col.ok) fields.color = col.error;
  if (!pl.ok) fields.plate = pl.error;
  if (!cap.ok) fields.seatCapacity = cap.error;
  if (!cat.ok) fields.category = cat.error;
  if (!mm.ok || !yr.ok || !col.ok || !pl.ok || !cap.ok || !cat.ok) return { ok: false, code: "VALIDATION", fields };

  const rec: VehicleRecord = {
    id: uuidv7(c.now().getTime()),
    ownerId: userId,
    makeModel: mm.value,
    year: yr.value,
    color: col.value,
    plateEnc: encryptField(pl.value.canonical, c.secrets.fieldKey),
    plateLast2: pl.value.last2,
    seatCapacity: cap.value,
    category: cat.value,
    status: "active",
    createdAt: c.now(),
  };
  if (!(await c.store.createVehicleLimited(rec, RIDE_POLICY.maxVehiclesPerUser))) return { ok: false, code: "LIMIT_REACHED" };
  return { ok: true, vehicle: toView(c, rec) };
}

/** غیرمالک و ناموجود هر دو NOT_FOUND (افشا نکردن وجود منبع — IDOR) */
async function owned(c: Container, userId: string, id: string): Promise<VehicleRecord | null> {
  if (!isUuid(id)) return null;
  const v = await c.store.getVehicle(id);
  return v && v.ownerId === userId && v.status === "active" ? v : null;
}

export async function updateVehicle(c: Container, userId: string, id: string, input: unknown): Promise<VehicleResult> {
  const v = await owned(c, userId, id);
  if (!v) return { ok: false, code: "NOT_FOUND" };
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const fields: Record<string, string> = {};
  const patch: Parameters<Container["store"]["updateVehicle"]>[1] = {};

  if (b.makeModel !== undefined) { const r = validateMakeModel(b.makeModel); r.ok ? (patch.makeModel = r.value) : (fields.makeModel = r.error); }
  if (b.year !== undefined) { const r = validateVehicleYear(b.year, jy(c)); r.ok ? (patch.year = r.value) : (fields.year = r.error); }
  if (b.color !== undefined) { const r = validateColor(b.color); r.ok ? (patch.color = r.value) : (fields.color = r.error); }
  if (b.category !== undefined) { const r = validateCategory(b.category); r.ok ? (patch.category = r.value) : (fields.category = r.error); }
  if (b.plate !== undefined) {
    const r = validatePlate(b.plate);
    if (r.ok) { patch.plateEnc = encryptField(r.value.canonical, c.secrets.fieldKey); patch.plateLast2 = r.value.last2; } else fields.plate = r.error;
  }
  if (b.seatCapacity !== undefined) { const r = validateSeatCapacity(b.seatCapacity); r.ok ? (patch.seatCapacity = r.value) : (fields.seatCapacity = r.error); }
  if (Object.keys(fields).length > 0 || Object.keys(patch).length === 0) return { ok: false, code: "VALIDATION", fields: Object.keys(fields).length ? fields : { _: "هیچ تغییری ارسال نشده است" } };

  // تغییر ظرفیت/پلاک/مدل در حالی که سفر آینده‌ای با این خودرو ثبت شده، اطلاعات منتشرشده را بی‌اعتبار می‌کند
  const risky = patch.seatCapacity !== undefined || patch.plateEnc !== undefined || patch.makeModel !== undefined;
  if (risky && (await c.store.countUpcomingRidesForVehicle(v.id, c.now())) > 0) return { ok: false, code: "HAS_UPCOMING_RIDES" };

  await c.store.updateVehicle(v.id, patch);
  const fresh = await c.store.getVehicle(v.id);
  return { ok: true, vehicle: toView(c, fresh!) };
}

export async function deleteVehicle(c: Container, userId: string, id: string): Promise<{ ok: true } | { ok: false; code: "NOT_FOUND" | "HAS_UPCOMING_RIDES" }> {
  const v = await owned(c, userId, id);
  if (!v) return { ok: false, code: "NOT_FOUND" };
  if ((await c.store.countUpcomingRidesForVehicle(v.id, c.now())) > 0) return { ok: false, code: "HAS_UPCOMING_RIDES" };
  await c.store.updateVehicle(v.id, { status: "disabled" }); // حذف نرم؛ سفرهای قدیمی به آن ارجاع دارند
  return { ok: true };
}
