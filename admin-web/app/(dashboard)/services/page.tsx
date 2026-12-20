"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Plus, Search, UserCheck } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDateTime, useT } from "@/lib/ui";
import { PRIORITY_RANK, STATES, requestState } from "@/lib/tasks";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Alert, Chips, DL, Drawer, ErrorState, Field, Loading, PageHeader, Panel, Status, useAction, useFeedback } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

type Filter = "all" | (typeof STATES)[number];

export default function ServiceRequestsPage() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useControl("services");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Row | null>(null);
  const rows = useMemo(() => (q.data?.rows ?? []).map((r): Row => ({ ...r, state: requestState(r) })), [q.data]);
  const visible = rows.filter(r => (filter === "all" || r.state === filter) && matches(r, search, ["serviceName", "ownerName", "ownerCode", "unitNumber", "workerName", "description"]));
  const select = (r: Row) => (r.task?.id ? router.push(`/tasks/${r.task.id}`) : setOpen(r));
  return (
    <>
      <PageHeader title={t("طلبات الخدمة", "Service requests")} description={t("كل طلبات الملاك وما أنشأته الإدارة. الطلب غير المُسند يُسند من هنا، والمُسند يُتابع من صفحة المهمة.", "Every request from owners or created by management. Unassigned requests are assigned here; assigned ones are followed on their task page.")}
        actions={<>
          <Link className="btn" href="/tasks">{t("لوحة المهام", "Task board")}</Link>
          <ExportButtons title={t("طلبات الخدمة", "Service requests")} file="cyrene-service-requests" rows={visible} columns={[
            { header: t("الخدمة", "Service"), value: r => r.serviceName }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("رقم المالك", "Owner ref."), value: r => r.ownerCode },
            { header: t("الوحدة", "Unit"), value: r => r.unitNumber }, { header: t("العامل", "Worker"), value: r => r.workerName }, { header: t("الموعد", "Scheduled"), value: r => fmtDateTime(r.scheduledAt, ar) },
            { header: t("الأولوية", "Priority"), value: r => r.priority ? codeLabel(r.priority, ar) : "" }, { header: t("الحالة", "Status"), value: r => codeLabel(r.state, ar) }]} />
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("طلب خدمة جديد", "New service request")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الخدمة أو المالك أو الوحدة أو العامل", "Service, owner, unit or worker")} aria-label={t("بحث في الطلبات", "Search requests")} /></div>
        <Chips value={filter} onChange={setFilter} items={(["all", ...STATES] as Filter[]).map(k => ({ key: k, label: k === "all" ? t("الكل", "All") : codeLabel(k, ar), count: rows.filter(r => k === "all" || r.state === k).length })).filter(c => c.key === "all" || c.count)} />
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} onRowClick={select} initialSort={{ key: "scheduledAt", dir: -1 }}
            empty={{ title: rows.length ? t("لا توجد طلبات مطابقة", "No requests match") : t("لا توجد طلبات خدمة بعد", "No service requests yet"), action: !rows.length ? <button className="btn btn-primary" onClick={() => setAdding(true)}>{t("إنشاء طلب", "Create a request")}</button> : undefined }}
            columns={[
              { key: "serviceName", header: t("الخدمة", "Service"), render: r => <span><span className="cell-main">{r.serviceName}</span>{r.description && <span className="cell-sub line-clamp-1 max-w-[260px]">{r.description}</span>}</span> },
              { key: "ownerName", header: t("المالك", "Owner"), render: r => <Link className="hover:text-gold-ink" href={`/owners/${r.ownerId}`} onClick={e => e.stopPropagation()}>{r.ownerName}</Link> },
              { key: "unitNumber", header: t("الوحدة", "Unit"), render: r => r.unitNumber ?? <span className="subtle">—</span> },
              { key: "workerName", header: t("العامل", "Worker"), render: r => r.workerName ?? <span className="subtle">{t("غير مسند", "Unassigned")}</span> },
              { key: "scheduledAt", header: t("الموعد", "Scheduled"), render: r => fmtDateTime(r.scheduledAt, ar) },
              { key: "priority", header: t("الأولوية", "Priority"), value: r => PRIORITY_RANK[r.priority] ?? 9, render: r => r.priority ? <Status code={r.priority} /> : <span className="subtle">—</span> },
              { key: "state", header: t("الحالة", "Status"), render: r => <Status code={r.state} /> },
            ]} />
        )}
      </Panel>
      {(adding || newFlag) && <RecordDrawer kind="services" title={t("طلب خدمة جديد", "New service request")} onClose={() => { setAdding(false); setNewFlag(null); }} />}
      {open && <AssignDrawer request={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** Assignment uses the existing /services/:id/assign workflow, so the worker gets the task through the normal dispatch path. */
function AssignDrawer({ request: r, onClose }: { request: Row; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const workers = useControl("workers");
  const units = useControl("units");
  const ownerUnits = (units.data?.rows ?? []).filter(u => u.ownerId === r.ownerId);
  const [workerId, setWorker] = useState("");
  const [unitId, setUnit] = useState<string>(r.unitId ?? "");
  const [tried, setTried] = useState(false);
  const pending = r.status === "PENDING";
  const active = (workers.data?.rows ?? []).filter(w => w.accountStatus === "ACTIVE" && w.status !== "SUSPENDED" && w.status !== "ON_LEAVE");
  const unitChoice = unitId || (ownerUnits.length === 1 ? ownerUnits[0].id : "");
  const assign = async () => {
    setTried(true);
    if (!workerId || !unitChoice) return;
    if (await run(() => api.post(`/services/${r.id}/assign`, { workerId, unitId: unitChoice }), t("تم إسناد الطلب", "Request assigned"))) { await qc.invalidateQueries(); onClose(); }
  };
  const cancel = async () => {
    if (!await confirm({ title: t("إلغاء الطلب؟", "Cancel this request?"), body: t("سيظهر الطلب كملغى للمالك. لا يمكن إلغاء طلب بعد إسناده.", "The owner will see the request as cancelled. A request can't be cancelled once assigned."), confirm: t("إلغاء الطلب", "Cancel request"), danger: true })) return;
    if (await run(() => api.patch(`/services/${r.id}/status`, { status: "CANCELLED" }), t("تم إلغاء الطلب", "Request cancelled"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Drawer title={r.serviceName} subtitle={t("طلب من ", "Requested by ") + r.ownerName} onClose={onClose}
      footer={pending ? <><button className="btn btn-danger" disabled={busy} onClick={cancel}><Ban aria-hidden />{t("إلغاء الطلب", "Cancel request")}</button><button className="btn btn-primary" disabled={busy} onClick={assign}><UserCheck aria-hidden />{busy ? t("جاري الإسناد…", "Assigning…") : t("إسناد للعامل", "Assign to worker")}</button></> : undefined}>
      <div className="flex flex-col gap-5">
        <DL items={[
          [t("الحالة", "Status"), <Status key="s" code={r.state} />], [t("الموعد", "Scheduled"), fmtDateTime(r.scheduledAt, ar)], [t("الأولوية", "Priority"), r.priority ? codeLabel(r.priority, ar) : null],
          [t("الموعد النهائي", "Deadline"), r.deadline ? fmtDateTime(r.deadline, ar) : null], [t("الوحدة", "Unit"), r.unitNumber], [t("الوصف", "Description"), r.description],
        ]} />
        {pending ? (
          <div className="form-grid">
            <div className="form-section">{t("الإسناد", "Assignment")}</div>
            <Field label={t("العامل", "Worker")} required invalid={tried && !workerId} hint={!active.length ? t("لا يوجد عاملون نشطون متاحون", "No active workers available") : undefined}>
              <select value={workerId} onChange={e => setWorker(e.target.value)}>
                <option value="">{t("اختيار عامل", "Choose a worker")}</option>
                {active.map(w => <option key={w.id} value={w.id}>{w.fullName} — {w.specialty}{w.onDuty ? t(" (في الخدمة)", " (on duty)") : ""}</option>)}
              </select>
            </Field>
            <Field label={t("الوحدة", "Unit")} required invalid={tried && !unitChoice} hint={!ownerUnits.length ? t("المالك ليس له وحدات مسجلة؛ أضيفوا وحدة من ملفه أولًا.", "This owner has no registered units; add one from their profile first.") : undefined}>
              <select value={unitChoice} onChange={e => setUnit(e.target.value)}>
                <option value="">{t("اختيار وحدة", "Choose a unit")}</option>
                {ownerUnits.map(u => <option key={u.id} value={u.id}>{[u.building, u.number].filter(Boolean).join(" / ")}</option>)}
              </select>
            </Field>
          </div>
        ) : <Alert tone="info">{r.status === "CANCELLED" ? t("هذا الطلب ملغى.", "This request was cancelled.") : t("هذا الطلب ليس بانتظار الإسناد.", "This request isn't waiting for assignment.")}</Alert>}
      </div>
    </Drawer>
  );
}
