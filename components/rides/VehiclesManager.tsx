"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge } from "../ui/Card";
import { Button, LinkButton } from "../ui/Button";
import { SelectField, TextField } from "../ui/Field";
import { toPersianDigits } from "../../lib/i18n/digits";
import { api, type ApiError } from "../auth/api";
import { CATEGORY_LABELS, type CategoryKey } from "./labels";
import { PageBanner } from "../layout/PageBanner";
import { EmptyState } from "../ui/EmptyState";

export interface VehicleItem {
  id: string;
  makeModel: string;
  year: number;
  color: string;
  plate: string;
  seatCapacity: number;
  category: CategoryKey;
}

const EMPTY = { makeModel: "", year: "", color: "", plate: "", seatCapacity: "5", category: "economy" };

export function VehiclesManager({ initial, next }: { initial: VehicleItem[]; next: string | null }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [v, setV] = useState(EMPTY);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((p) => ({ ...p, [k]: e.target.value }));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await api<{ vehicle: VehicleItem }>("/api/vehicles", { method: "POST", json: { ...v, seatCapacity: Number(v.seatCapacity) } });
      setItems((p) => [...p, r.vehicle]);
      setV(EMPTY);
      router.refresh();
    } catch (err) {
      const a = err as ApiError;
      setFields(a.fields ?? {});
      setError(a.fields ? null : a.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api(`/api/vehicles/${id}`, { method: "DELETE" });
      setItems((p) => p.filter((x) => x.id !== id));
      router.refresh();
    } catch (err) {
      setError((err as ApiError).message);
    }
  }

  return (
    <div className="page-wide">
      <PageBanner title="خودروهای من" subtitle="پلاک فقط برای شما و در صورت نیاز ناظران نمایش داده می‌شود؛ هم‌سفران فقط مدل، رنگ و دو رقم آخر پلاک را می‌بینند." art="travel" />
      {error ? <Alert tone="danger">{error}</Alert> : null}

      <div className="stack">
        {items.length === 0 ? <EmptyState art="travel" title="هنوز خودرویی ثبت نکرده‌اید" text="برای ثبت سفر، اول خودروی خود را اضافه کنید." /> : null}
        {items.map((it) => (
          <div key={it.id} className="card list-card">
            <div>
              <strong>{it.makeModel}</strong> <span className="muted">({it.color}، {toPersianDigits(it.year)})</span>
              <div className="muted">پلاک: <bdi>{toPersianDigits(it.plate)}</bdi></div>
            </div>
            <div className="row">
              <Badge tone="info">{CATEGORY_LABELS[it.category]}</Badge>
              <Badge tone="neutral">{toPersianDigits(it.seatCapacity)} نفر</Badge>
              <Button variant="ghost" size="sm" onClick={() => remove(it.id)} aria-label={`حذف ${it.makeModel}`}>
                حذف
              </Button>
            </div>
          </div>
        ))}
      </div>

      {items.length < 3 ? (
        <form onSubmit={add} className="card stack" noValidate>
          <h2 style={{ fontSize: "1.2rem" }}>افزودن خودرو</h2>
          <div className="form-grid">
            <TextField label="مدل خودرو" icon="car" placeholder="مثلاً پژو ۲۰۶" value={v.makeModel} onChange={set("makeModel")} error={fields.makeModel} required />
            <TextField label="سال ساخت (شمسی)" inputMode="numeric" placeholder="۱۳۹۸" value={v.year} onChange={set("year")} error={fields.year} required />
            <TextField label="رنگ" value={v.color} onChange={set("color")} error={fields.color} required />
            <TextField label="پلاک" dir="ltr" placeholder="12 ب 345 - 67" value={v.plate} onChange={set("plate")} error={fields.plate} hint="نمونه: ۱۲ ب ۳۴۵ - ۶۷" required />
            <SelectField
              label="ظرفیت کل (با راننده)"
              icon="seat"
              value={v.seatCapacity}
              onChange={set("seatCapacity")}
              error={fields.seatCapacity}
              options={[2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: `${toPersianDigits(n)} نفر` }))}
              required
            />
            <SelectField
              label="نوع خودرو"
              value={v.category}
              onChange={set("category")}
              error={fields.category}
              options={(Object.keys(CATEGORY_LABELS) as CategoryKey[]).map((k) => ({ value: k, label: CATEGORY_LABELS[k] }))}
              required
            />
          </div>
          <Button type="submit" loading={busy}>
            ذخیره‌ی خودرو
          </Button>
        </form>
      ) : (
        <Alert tone="info">به سقف ۳ خودرو رسیده‌اید.</Alert>
      )}

      {next && items.length > 0 ? <LinkButton href={next}>ادامه</LinkButton> : null}
    </div>
  );
}
