"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "../ui/Card";
import { Button } from "../ui/Button";
import { loadNeshanSdk, type NmpMap } from "../../lib/map/sdk";
import type { LatLng } from "../../lib/map";

/**
 * نقشه‌ی تعاملی نشان — فقط با کلیک کاربر بارگذاری می‌شود (قبل از آن هیچ درخواستی به سرویس بیرونی نمی‌رود؛
 * با بارگذاری، نشانی IP کاربر برای نشان ارسال می‌شود و همین را در UI می‌گوییم).
 * هر خطا (شبکه، کلید، SDK) ⇒ پیام و گزینه‌ی تلاش دوباره؛ طرح ساده‌ی مسیر همیشه بالاتر هست.
 */
export function NeshanMapLoader({ webKey, origin, dest, originLabel, destLabel }: { webKey: string; origin: LatLng; dest: LatLng; originLabel: string; destLabel: string }) {
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<NmpMap | null>(null);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  async function show() {
    if (state === "loading" || state === "ready") return;
    setState("loading");
    try {
      const nmp = await loadNeshanSdk();
      if (!box.current) return;
      const m = new nmp.Map({
        container: box.current,
        mapKey: webKey,
        center: [(origin.lng + dest.lng) / 2, (origin.lat + dest.lat) / 2],
        zoom: 8,
        poi: false,
        traffic: false,
        trackResize: true,
      });
      new nmp.Marker({ color: "#2457d6" }).setLngLat([origin.lng, origin.lat]).addTo(m);
      new nmp.Marker({ color: "#0b1f3a" }).setLngLat([dest.lng, dest.lat]).addTo(m);
      m.fitBounds(
        [
          [Math.min(origin.lng, dest.lng), Math.min(origin.lat, dest.lat)],
          [Math.max(origin.lng, dest.lng), Math.max(origin.lat, dest.lat)],
        ],
        { padding: 48, maxZoom: 14, duration: 0 },
      );
      map.current = m;
      setState("ready");
    } catch {
      map.current?.remove();
      map.current = null;
      setState("error");
    }
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      {state === "idle" || state === "error" ? (
        <>
          {state === "error" ? <Alert tone="warning">نقشه بارگذاری نشد. طرح ساده‌ی مسیر همچنان معتبر است؛ می‌توانید دوباره تلاش کنید.</Alert> : null}
          <div className="row">
            <Button variant="secondary" size="sm" onClick={show}>{state === "error" ? "تلاش دوباره" : "نمایش نقشه‌ی تعاملی"}</Button>
          </div>
          <p className="muted" style={{ fontSize: "0.85rem" }}>با نمایش نقشه، اطلاعات اتصال شما (مثل نشانی IP) برای سرویس نقشه‌ی نشان ارسال می‌شود.</p>
        </>
      ) : null}
      <div ref={box} className="route-map-canvas" hidden={state === "idle" || state === "error"} role="region" aria-label={`نقشه‌ی مسیر ${originLabel} به ${destLabel}`} aria-busy={state === "loading"} />
    </div>
  );
}
