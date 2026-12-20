"use client";
import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Check, CheckCheck, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDate, fmtDateTime, fmtTime, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Panel, Status, useAction, useFeedback } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

export default function AppointmentsPage() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const q = useControl("appointments", { refetch: 30_000 });
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState<Row | null>(null);
  const rows = q.data?.rows ?? [];
  const now = Date.now();
  const requests = rows.filter(r => r.status === "PENDING").sort((a, b) => +new Date(a.requestedAt) - +new Date(b.requestedAt));
  const coming = rows.filter(r => r.status === "CONFIRMED" && +new Date(r.requestedAt) >= now - 3600000).sort((a, b) => +new Date(a.requestedAt) - +new Date(b.requestedAt));
  const history = rows.filter(r => filter === "all" || r.status === filter);
  const set = async (r: Row, status: string) => {
    if (status === "REJECTED" && !await confirm({ title: t("رفض طلب الموعد؟", "Decline this appointment request?"), body: `${r.ownerName} — ${fmtDateTime(r.requestedAt, ar)}`, confirm: t("رفض", "Decline"), danger: true })) return;
    const body = { ownerId: r.ownerId, requestedAt: r.requestedAt, status, notes: r.notes ?? "", purpose: r.purpose ?? "" };
    if (await run(() => api.patch(`/control/appointments/${r.id}`, body), t(`تم تحديث الموعد: ${codeLabel(status, true)}`, `Appointment updated: ${codeLabel(status, false)}`))) await qc.invalidateQueries();
  };
  const card = (r: Row, actions: React.ReactNode) => (
    <li key={r.id} className="flex flex-wrap items-center gap-4 py-3 border-b border-line last:border-0">
      <div className="w-[72px] text-center rounded-lg bg-surface-2 border border-line py-1.5"><div className="text-[12px] subtle">{fmtDate(r.requestedAt, ar).split(" ").slice(0, 2).join(" ")}</div><div className="font-semibold num">{fmtTime(r.requestedAt, ar)}</div></div>
      <div className="min-w-0 flex-1"><Link className="font-semibold hover:text-gold-ink" href={`/owners/${r.ownerId}`}>{r.ownerName}</Link><p className="text-[13px] text-muted line-clamp-2">{r.purpose ? <b className="font-medium">{r.purpose} · </b> : null}{r.notes ?? t("بدون تفاصيل", "No details")}</p></div>
      <div className="flex gap-1.5">{actions}</div>
    </li>
  );
  return (
    <>
      <PageHeader title={t("المواعيد", "Appointments")} description={t("طلبات الملاك لمقابلة الإدارة. يصل إشعار للمالك عند التأكيد أو الرفض.", "Owner requests to meet management. The owner is notified when a request is confirmed or declined.")}
        actions={<>
          <Link className="btn" href="/calendar">{t("التقويم", "Calendar")}</Link>
          <ExportButtons title={t("المواعيد", "Appointments")} file="cyrene-appointments" rows={history} columns={[{ header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("الموعد", "When"), value: r => fmtDateTime(r.requestedAt, ar) }, { header: t("الغرض", "Purpose"), value: r => r.purpose }, { header: t("التفاصيل", "Details"), value: r => r.notes }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }]} />
          <button className="btn btn-primary" onClick={() => setAdding(true)}><CalendarPlus aria-hidden />{t("موعد جديد", "New appointment")}</button>
        </>} />
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div> : <>
        <div className="grid gap-5 lg:grid-cols-2 mb-5">
          <Panel title={t("طلبات بانتظار الرد", "Requests waiting for a reply")} description={t(`${requests.length} طلب`, `${requests.length} requests`)}>
            {requests.length ? <ul>{requests.map(r => card(r, <>
              <button className="btn btn-sm btn-ok" disabled={busy || +new Date(r.requestedAt) < now} title={+new Date(r.requestedAt) < now ? t("الموعد مضى", "This time has passed") : undefined} onClick={() => set(r, "CONFIRMED")}><Check aria-hidden />{t("تأكيد", "Confirm")}</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => set(r, "REJECTED")}><X aria-hidden />{t("رفض", "Decline")}</button>
            </>))}</ul> : <Empty title={t("لا توجد طلبات معلقة", "No pending requests")} />}
          </Panel>
          <Panel title={t("مواعيد مؤكدة قادمة", "Upcoming confirmed")}>
            {coming.length ? <ul>{coming.map(r => card(r, <button className="btn btn-sm" disabled={busy || +new Date(r.requestedAt) > now} title={+new Date(r.requestedAt) > now ? t("يُسجَّل بعد موعد المقابلة", "Can be marked after the meeting time") : undefined} onClick={() => set(r, "DONE")}><CheckCheck aria-hidden />{t("تمت", "Mark done")}</button>))}</ul> : <Empty title={t("لا توجد مواعيد قادمة", "No upcoming appointments")} />}
          </Panel>
        </div>
        <Panel flush title={t("كل المواعيد", "All appointments")} actions={<Chips value={filter} onChange={setFilter} items={["all", "PENDING", "CONFIRMED", "DONE", "REJECTED"].map(k => ({ key: k, label: k === "all" ? t("الكل", "All") : codeLabel(k, ar), count: rows.filter(r => k === "all" || r.status === k).length }))} />}>
          <DataTable rows={history} onRowClick={setEdit} initialSort={{ key: "requestedAt", dir: -1 }} empty={{ title: t("لا توجد مواعيد", "No appointments") }} columns={[
            { key: "requestedAt", header: t("الموعد", "When"), render: r => <span className="cell-main">{fmtDateTime(r.requestedAt, ar)}</span> }, { key: "ownerName", header: t("المالك", "Owner") },
            { key: "purpose", header: t("الغرض", "Purpose"), render: r => r.purpose ?? "—" }, { key: "notes", header: t("التفاصيل", "Details"), render: r => <span className="line-clamp-1 max-w-[320px]">{r.notes ?? "—"}</span> },
            { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          ]} />
        </Panel>
      </>}
      {adding && <RecordDrawer kind="appointments" defaults={{ status: "CONFIRMED" }} title={t("موعد جديد", "New appointment")} onClose={() => setAdding(false)} />}
      {edit && <RecordDrawer kind="appointments" row={edit} title={t("تعديل الموعد", "Edit appointment")} onClose={() => setEdit(null)} />}
    </>
  );
}
