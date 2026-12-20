"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useControl } from "@/hooks/useControl";
import { fmtTime, useT } from "@/lib/ui";
import { requestState } from "@/lib/tasks";
import { Chips, ErrorState, Loading, PageHeader, Panel } from "@/components/ui/kit";

type Kind = "appointment" | "booking" | "service";
type Item = { id: string; kind: Kind; at: Date; label: string; href: string };
const COLORS: Record<Kind, string> = { appointment: "rgb(var(--gold) / .22)", booking: "rgb(var(--info) / .16)", service: "rgb(var(--ok) / .16)" };
const dayKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });

export default function CalendarPage() {
  const { t, ar, locale } = useT();
  const router = useRouter();
  const appointments = useControl("appointments");
  const bookings = useControl("bookings");
  const services = useControl("services");
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [show, setShow] = useState<"all" | Kind>("all");
  const items = useMemo<Item[]>(() => [
    ...(appointments.data?.rows ?? []).filter(r => r.status !== "REJECTED").map(r => ({ id: r.id, kind: "appointment" as const, at: new Date(r.requestedAt), label: r.ownerName, href: "/appointments" })),
    ...(bookings.data?.rows ?? []).filter(r => r.status === "CONFIRMED" || r.status === "PENDING").map(r => ({ id: r.id, kind: "booking" as const, at: new Date(r.startsAt), label: `${r.facilityName} — ${r.ownerName}`, href: "/facilities" })),
    ...(services.data?.rows ?? []).filter(r => r.status !== "CANCELLED").map(r => ({ id: r.id, kind: "service" as const, at: new Date(r.scheduledAt), label: `${r.serviceName} — ${r.unitNumber ?? r.ownerName}`, href: r.task?.id ? `/tasks/${r.task.id}` : "/services", state: requestState(r) })),
  ], [appointments.data, bookings.data, services.data]);
  const byDay = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) if (show === "all" || i.kind === show) m.set(dayKey(i.at), [...(m.get(dayKey(i.at)) ?? []), i]);
    m.forEach(v => v.sort((a, b) => +a.at - +b.at));
    return m;
  }, [items, show]);
  // Week starts on Saturday, as in Egypt.
  const first = new Date(cursor); const offset = (first.getDay() + 1) % 7;
  const start = new Date(first); start.setDate(1 - offset); start.setHours(12); // noon keeps the Cairo day key stable across time zones
  const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const today = dayKey(new Date());
  const dow = Array.from({ length: 7 }, (_, i) => days[i].toLocaleDateString(locale, { weekday: "short" }));
  const loading = appointments.isLoading || bookings.isLoading || services.isLoading;
  const error = appointments.error ?? bookings.error ?? services.error;
  const move = (n: number) => setCursor(c => new Date(c.getFullYear(), c.getMonth() + n, 1));
  const kinds: [Kind, string][] = [["appointment", t("مواعيد الإدارة", "Appointments")], ["booking", t("حجوزات المرافق", "Reservations")], ["service", t("طلبات الخدمة", "Service visits")]];
  return (
    <>
      <PageHeader title={t("التقويم", "Calendar")} description={t("المواعيد والحجوزات وزيارات الخدمة في شهر واحد.", "Appointments, reservations and service visits for the month.")} />
      <Panel flush head={<div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button className="icon-btn" onClick={() => move(-1)} aria-label={t("الشهر السابق", "Previous month")}>{ar ? <ChevronRight aria-hidden /> : <ChevronLeft aria-hidden />}</button>
          <h2 className="min-w-[150px] text-center text-[17px] font-semibold">{cursor.toLocaleDateString(locale, { month: "long", year: "numeric" })}</h2>
          <button className="icon-btn" onClick={() => move(1)} aria-label={t("الشهر التالي", "Next month")}>{ar ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}</button>
        </div>
        <button className="btn btn-sm" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); }}>{t("اليوم", "Today")}</button>
      </div>} actions={<Chips value={show} onChange={setShow} items={[{ key: "all", label: t("الكل", "All") }, ...kinds.map(([key, label]) => ({ key, label }))]} />}>
        {loading ? <Loading rows={6} /> : error ? <ErrorState error={error} /> : (
          <>
            <div className="flex flex-wrap gap-4 px-5 py-3 text-[12.5px] border-b border-line">{kinds.map(([k, label]) => <span key={k} className="flex items-center gap-1.5"><i className="legend-dot" style={{ background: COLORS[k] }} />{label}</span>)}</div>
            <div className="cal">
              {dow.map(d => <div key={d} className="cal-dow">{d}</div>)}
              {days.map(d => {
                const key = dayKey(d), list = byDay.get(key) ?? [];
                return (
                  <div key={key} className={[d.getMonth() !== cursor.getMonth() && "out", key === today && "today"].filter(Boolean).join(" ")}>
                    <span className="day-num num">{d.getDate()}</span>
                    {list.slice(0, 3).map(i => <button key={i.kind + i.id} className="cal-item" style={{ background: COLORS[i.kind] }} title={`${fmtTime(i.at, ar)} ${i.label}`} onClick={() => router.push(i.href)}><span className="num">{fmtTime(i.at, ar)}</span> {i.label}</button>)}
                    {list.length > 3 && <span className="block text-[11.5px] subtle mt-1">{t(`+${list.length - 3} أخرى`, `+${list.length - 3} more`)}</span>}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
