"use client";
import { useState } from "react";
import Link from "next/link";
import { useAdmin } from "@/hooks/useControl";
import { codeLabel, fmtDate, fmtMoney, fmtNumber, useT } from "@/lib/ui";
import { actionLabel } from "@/lib/audit";
import { DataTable } from "@/components/ui/DataTable";
import { BarList, MonthBars } from "@/components/ui/Charts";
import { Chips, ErrorState, Field, Loading, PageHeader, Panel, Stars } from "@/components/ui/kit";
import { ExportButtons } from "@/components/data/ImportExport";

type Count = { name: string; value: number };
type Report = {
  range: { from: string; to: string };
  property: { units: number; owned: number; unowned: number; owners: number; byType: Count[]; byBlock: Count[] };
  requests: { total: number; byStatus: Count[]; byMonth: Count[]; byCategory: Count[] };
  services: { name: string; category: string; requests: number; completed: number; rating: number | null }[];
  workers: { id: string; name: string; tasks: number; completed: number; returned: number; rating: number | null; averageHours: number | null; attendanceDays: number }[];
  complaints: { total: number; byStatus: Count[]; byDirection: Count[]; byMonth: Count[] };
  bookings: { total: number; byStatus: Count[]; byFacility: Count[]; hoursBooked: number };
  appointments: { total: number; byStatus: Count[]; byMonth: Count[] };
  payments: { total: number; paid: number; pending: number; overdue: number; byStatus: Count[]; byMonth: { name: string; paid: number; due: number }[] };
  security: { visitors: number; viaQr: number; walkIn: number; stillInside: number; visitorsByMonth: Count[]; invitations: number; invitationsByStatus: Count[]; invitationsByMonth: Count[]; incidentsBySeverity: Count[]; incidentsByStatus: Count[]; emergenciesByCategory: Count[]; emergenciesByStatus: Count[] };
  audit: { total: number; failures: number; byAction: Record<string, number> };
};
type Preset = "30" | "90" | "year" | "12m" | "custom";
const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
function rangeOf(p: Preset, from: string, to: string) {
  const now = new Date();
  if (p === "custom") return { from, to };
  if (p === "year") return { from: `${now.getFullYear()}-01-01`, to: iso(now) };
  const days = p === "30" ? 30 : p === "90" ? 90 : 365;
  return { from: iso(new Date(+now - (days - 1) * 86400000)), to: iso(now) };
}

export default function ReportsPage() {
  const { t, ar } = useT();
  const [preset, setPreset] = useState<Preset>("12m");
  const [custom, setCustom] = useState({ from: iso(new Date(Date.now() - 29 * 86400000)), to: iso(new Date()) });
  const range = rangeOf(preset, custom.from, custom.to);
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const q = useAdmin<Report>(valid ? `reports?from=${range.from}&to=${range.to}` : null, 0);
  const r = q.data;
  const n = (v: number) => fmtNumber(v, ar);
  const label = (c: Count[]) => c.map(x => ({ ...x, name: codeLabel(x.name, ar) }));
  // Every month in the period gets a slot, so empty months show as zero instead of disappearing.
  const span = (() => { if (!r) return [] as string[]; const out: string[] = []; const [fy, fm] = iso(new Date(r.range.from)).split("-").map(Number); const [ty, tm] = iso(new Date(r.range.to)).split("-").map(Number); for (let y = fy, m = fm; y < ty || (y === ty && m <= tm); m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, "0")}`); return out; })();
  const months = (a: Count[], b?: Count[]) => span.map(k => ({ month: k, a: a.find(x => x.name === k)?.value ?? 0, ...(b ? { b: b.find(x => x.name === k)?.value ?? 0 } : {}) }));
  const moneyMonths = (xs: { name: string; paid: number; due: number }[]) => span.map(k => ({ month: k, a: xs.find(x => x.name === k)?.due ?? 0, b: xs.find(x => x.name === k)?.paid ?? 0 }));
  const period = r ? `${fmtDate(r.range.from, ar)} — ${fmtDate(r.range.to, ar)}` : "";
  return (
    <>
      <PageHeader title={t("التقارير والتحليلات", "Reports and analytics")} description={t("أرقام الفترة المختارة من السجلات الفعلية. لكل جدول تصدير Excel وPDF.", "Figures for the chosen period from actual records. Every table exports to Excel and PDF.")} />
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <Chips value={preset} onChange={setPreset} items={[{ key: "30", label: t("آخر 30 يومًا", "Last 30 days") }, { key: "90", label: t("آخر 90 يومًا", "Last 90 days") }, { key: "year", label: t("هذا العام", "This year") }, { key: "12m", label: t("آخر 12 شهرًا", "Last 12 months") }, { key: "custom", label: t("فترة مخصصة", "Custom range") }]} />
        {preset === "custom" && <div className="flex gap-3">
          <Field label={t("من", "From")}><input type="date" value={custom.from} max={custom.to} onChange={e => setCustom({ ...custom, from: e.target.value })} /></Field>
          <Field label={t("إلى", "To")} invalid={!valid}><input type="date" value={custom.to} min={custom.from} onChange={e => setCustom({ ...custom, to: e.target.value })} /></Field>
        </div>}
      </div>
      {!valid ? <div className="panel"><ErrorState error={new Error(t("تاريخ البداية بعد تاريخ النهاية.", "The start date is after the end date."))} /></div>
        : q.isLoading || !r ? (q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div> : <div className="panel"><Loading rows={8} /></div>) : (
        <div className="flex flex-col gap-5">
          <div className="ledger" style={{ "--cols": 6 } as React.CSSProperties}>
            <div><span className="caption">{t("طلبات الخدمة", "Service requests")}</span><span className="figure">{n(r.requests.total)}</span></div>
            <div><span className="caption">{t("زوار البوابة", "Gate visitors")}</span><span className="figure">{n(r.security.visitors)}</span><span className="note">{t(`${r.security.viaQr} بدعوة QR`, `${r.security.viaQr} with QR`)}</span></div>
            <div><span className="caption">{t("الشكاوى", "Complaints")}</span><span className="figure">{n(r.complaints.total)}</span></div>
            <div><span className="caption">{t("الحجوزات", "Reservations")}</span><span className="figure">{n(r.bookings.total)}</span><span className="note">{t(`${n(r.bookings.hoursBooked)} ساعة مؤكدة`, `${n(r.bookings.hoursBooked)} confirmed hours`)}</span></div>
            <div><span className="caption">{t("المحصّل", "Collected")}</span><span className="figure md">{fmtMoney(r.payments.paid, ar)}</span></div>
            <div><span className="caption">{t("متأخر السداد", "Overdue")}</span><span className={`figure md ${r.payments.overdue ? "text-bad" : ""}`}>{fmtMoney(r.payments.overdue, ar)}</span></div>
          </div>
          <p className="subtle text-[12.5px] -mt-2">{t("الفترة: ", "Period: ")}{period}. {t("الطلبات حسب موعدها، والمدفوعات حسب تاريخ الاستحقاق، والدعوات حسب تاريخ إصدارها المسجل.", "Requests by scheduled date, payments by due date, invitations by recorded issue date.")}</p>

          <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
            <Panel title={t("طلبات الخدمة شهريًا", "Service requests by month")}>{r.requests.byMonth.length ? <MonthBars data={months(r.requests.byMonth)} a={t("الطلبات", "Requests")} /> : <p className="subtle">{t("لا توجد طلبات في هذه الفترة.", "No requests in this period.")}</p>}</Panel>
            <Panel title={t("حسب الحالة والتصنيف", "By status and category")}>
              <div className="flex flex-col gap-5"><BarList items={label(r.requests.byStatus)} emptyTitle={t("لا بيانات", "No data")} /><BarList items={r.requests.byCategory} emptyTitle={t("لا بيانات", "No data")} /></div>
            </Panel>
          </div>

          <Panel flush title={t("أداء الخدمات", "Service performance")} actions={<ExportButtons title={t("أداء الخدمات", "Service performance")} file="cyrene-report-services" rows={r.services} summary={[[t("الفترة", "Period"), period]]} columns={[{ header: t("الخدمة", "Service"), value: x => x.name }, { header: t("التصنيف", "Category"), value: x => x.category }, { header: t("الطلبات", "Requests"), value: x => x.requests }, { header: t("المكتمل", "Completed"), value: x => x.completed }, { header: t("متوسط التقييم", "Average rating"), value: x => x.rating }]} />}>
            <DataTable rows={r.services} rowKey={x => x.name} initialSort={{ key: "requests", dir: -1 }} empty={{ title: t("لا توجد طلبات في هذه الفترة", "No requests in this period") }} columns={[
              { key: "name", header: t("الخدمة", "Service"), render: x => <span className="cell-main">{x.name}</span> }, { key: "category", header: t("التصنيف", "Category") },
              { key: "requests", header: t("الطلبات", "Requests"), num: true }, { key: "completed", header: t("المكتمل", "Completed"), num: true },
              { key: "rate", header: t("نسبة الإنجاز", "Completion"), num: true, value: x => (x.requests ? x.completed / x.requests : 0), render: x => x.requests ? `${Math.round((100 * x.completed) / x.requests)}%` : "—" },
              { key: "rating", header: t("التقييم", "Rating"), render: x => <Stars value={x.rating} /> },
            ]} />
          </Panel>

          <Panel flush title={t("أداء العاملين", "Worker performance")} actions={<ExportButtons title={t("أداء العاملين", "Worker performance")} file="cyrene-report-workers" rows={r.workers} summary={[[t("الفترة", "Period"), period]]} columns={[{ header: t("العامل", "Worker"), value: x => x.name }, { header: t("المهام", "Tasks"), value: x => x.tasks }, { header: t("المكتمل", "Completed"), value: x => x.completed }, { header: t("أعيدت للتعديل", "Returned"), value: x => x.returned }, { header: t("متوسط التقييم", "Average rating"), value: x => x.rating }, { header: t("متوسط المدة (س)", "Average hours"), value: x => x.averageHours }, { header: t("أيام الحضور", "Days attended"), value: x => x.attendanceDays }]} />}>
            <DataTable rows={r.workers} initialSort={{ key: "completed", dir: -1 }} empty={{ title: t("لا توجد مهام في هذه الفترة", "No tasks in this period") }} columns={[
              { key: "name", header: t("العامل", "Worker"), render: x => <Link className="cell-main hover:text-gold-ink" href={`/workers/${x.id}`}>{x.name}</Link> },
              { key: "tasks", header: t("المهام", "Tasks"), num: true }, { key: "completed", header: t("المكتمل", "Completed"), num: true }, { key: "returned", header: t("أعيدت", "Returned"), num: true },
              { key: "averageHours", header: t("متوسط المدة (س)", "Avg. hours"), num: true, render: x => x.averageHours ?? "—" }, { key: "attendanceDays", header: t("أيام الحضور", "Days attended"), num: true },
              { key: "rating", header: t("التقييم", "Rating"), render: x => <Stars value={x.rating} /> },
            ]} />
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title={t("المدفوعات حسب شهر الاستحقاق", "Payments by due month")} actions={<ExportButtons title={t("المدفوعات الشهرية", "Payments by month")} file="cyrene-report-payments" rows={r.payments.byMonth} summary={[[t("المدفوع", "Paid"), fmtMoney(r.payments.paid, ar)], [t("المستحق", "Due"), fmtMoney(r.payments.pending, ar)], [t("المتأخر", "Overdue"), fmtMoney(r.payments.overdue, ar)]]} columns={[{ header: t("الشهر", "Month"), value: x => x.name }, { header: t("المستحق", "Due"), value: x => x.due }, { header: t("المدفوع", "Paid"), value: x => x.paid }]} />}>
              {r.payments.byMonth.length ? <MonthBars data={moneyMonths(r.payments.byMonth)} a={t("المستحق", "Due")} b={t("المدفوع", "Paid")} /> : <p className="subtle">{t("لا توجد مدفوعات مستحقة في هذه الفترة.", "No payments due in this period.")}</p>}
            </Panel>
            <Panel title={t("زوار البوابة والدعوات", "Gate visitors and invitations")}>
              {r.security.visitorsByMonth.length || r.security.invitationsByMonth.length ? <MonthBars data={months(r.security.visitorsByMonth, r.security.invitationsByMonth)} a={t("الزوار", "Visitors")} b={t("دعوات صادرة", "Invitations issued")} /> : <p className="subtle">{t("لا توجد حركة في هذه الفترة.", "No activity in this period.")}</p>}
            </Panel>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            <Panel title={t("الشكاوى", "Complaints")}><div className="flex flex-col gap-4"><BarList items={label(r.complaints.byStatus)} emptyTitle={t("لا شكاوى", "None")} /><BarList items={label(r.complaints.byDirection)} emptyTitle={t("لا شكاوى", "None")} /></div></Panel>
            <Panel title={t("حجوزات المرافق", "Reservations")}><div className="flex flex-col gap-4"><BarList items={r.bookings.byFacility} emptyTitle={t("لا حجوزات", "None")} /><BarList items={label(r.bookings.byStatus)} emptyTitle={t("لا حجوزات", "None")} /></div></Panel>
            <Panel title={t("الحوادث والطوارئ", "Incidents and emergencies")}><div className="flex flex-col gap-4"><BarList items={label(r.security.incidentsBySeverity)} emptyTitle={t("لا حوادث", "No incidents")} /><BarList items={label(r.security.emergenciesByCategory)} emptyTitle={t("لا بلاغات طوارئ", "No emergencies")} /></div></Panel>
            <Panel title={t("العقارات", "Property")}><div className="flex flex-col gap-4">
              <p className="text-[13.5px]">{t(`${r.property.units} وحدة: ${r.property.owned} مملوكة و${r.property.unowned} بدون مالك، و${r.property.owners} مالك مسجل.`, `${r.property.units} units: ${r.property.owned} owned, ${r.property.unowned} without an owner; ${r.property.owners} registered owners.`)}</p>
              <BarList items={label(r.property.byType)} emptyTitle={t("لا وحدات", "No units")} />
            </div></Panel>
          </div>

          <Panel flush title={t("نشاط النظام", "System activity")} description={t(`${r.audit.total} عملية مسجلة، منها ${r.audit.failures} لم تكتمل.`, `${r.audit.total} recorded actions, ${r.audit.failures} of them unsuccessful.`)}
            actions={<ExportButtons title={t("نشاط النظام", "System activity")} file="cyrene-report-activity" rows={Object.entries(r.audit.byAction).map(([action, count]) => ({ action, count }))} summary={[[t("الفترة", "Period"), period]]} columns={[{ header: t("العملية", "Action"), value: x => actionLabel(x.action, ar) }, { header: t("العدد", "Count"), value: x => x.count }]} />}>
            <DataTable rows={Object.entries(r.audit.byAction).map(([action, count]) => ({ action, count }))} rowKey={x => x.action} initialSort={{ key: "count", dir: -1 }} pageSize={10} empty={{ title: t("لا نشاط في هذه الفترة", "No activity in this period") }} columns={[
              { key: "action", header: t("العملية", "Action"), value: x => actionLabel(x.action, ar), render: x => actionLabel(x.action, ar) }, { key: "count", header: t("العدد", "Count"), num: true },
            ]} />
          </Panel>
        </div>
      )}
    </>
  );
}
