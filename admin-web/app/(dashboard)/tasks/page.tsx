"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Columns3, List, Search } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDateTime, mediaSrc, useT } from "@/lib/ui";
import { PRIORITY_RANK, requestState } from "@/lib/tasks";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Panel, Seg, Stars, Status } from "@/components/ui/kit";
import { ExportButtons } from "@/components/data/ImportExport";

const COLUMNS = ["ASSIGNED", "IN_PROGRESS", "DELAYED", "AWAITING_APPROVAL", "RETURNED", "COMPLETED"] as const;
type Filter = "all" | (typeof COLUMNS)[number] | "CANCELLED";

export default function TasksPage() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useControl("tasks", { refetch: 30_000 });
  const [stateFlag] = useQueryFlag("state");
  const [view, setView] = useState<"board" | "table">("board");
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [worker, setWorker] = useState("all");
  useEffect(() => { if (stateFlag) { setFilter(stateFlag as Filter); setView("table"); } }, [stateFlag]);
  const rows = useMemo(() => (q.data?.rows ?? []).map((r): Row => ({ ...r, state: requestState(r) })), [q.data]);
  const workers = [...new Map(rows.filter(r => r.workerId).map(r => [r.workerId, r.workerName])).entries()];
  const scoped = rows.filter(r => (worker === "all" || r.workerId === worker) && matches(r, search, ["serviceName", "ownerName", "unitNumber", "workerName", "workerCode", "ownerCode"]));
  const visible = scoped.filter(r => filter === "all" || r.state === filter);
  const open = (r: Row) => router.push(`/tasks/${r.id}`);
  return (
    <>
      <PageHeader title={t("المهام", "Tasks")} description={t("كل طلب أُسند لعامل يصبح مهمة. تتغير حالتها من تطبيق العامل ومن مراجعة المشرف فقط.", "Every assigned request becomes a task. Its status changes only through the worker app and supervisor review.")}
        actions={<>
          <Link className="btn" href="/services">{t("طلبات الخدمة", "Service requests")}</Link>
          <ExportButtons title={t("سجل المهام", "Task register")} file="cyrene-tasks" rows={visible} columns={[
            { header: t("الخدمة", "Service"), value: r => r.serviceName }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("الوحدة", "Unit"), value: r => r.unitNumber },
            { header: t("العامل", "Worker"), value: r => r.workerName }, { header: t("الموعد", "Scheduled"), value: r => fmtDateTime(r.scheduledAt, ar) }, { header: t("بدأ", "Started"), value: r => fmtDateTime(r.startedAt, ar) },
            { header: t("انتهى", "Finished"), value: r => fmtDateTime(r.endedAt, ar) }, { header: t("الحالة", "Status"), value: r => codeLabel(r.state, ar) }, { header: t("تقييم المالك", "Owner rating"), value: r => r.ownerRating }]} />
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الخدمة أو المالك أو الوحدة", "Service, owner or unit")} aria-label={t("بحث في المهام", "Search tasks")} /></div>
        {workers.length > 1 && <select className="select w-auto" value={worker} onChange={e => setWorker(e.target.value)} aria-label={t("العامل", "Worker")}><option value="all">{t("كل العاملين", "All workers")}</option>{workers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}
        {view === "table" && <Chips value={filter} onChange={setFilter} items={(["all", ...COLUMNS, "CANCELLED"] as Filter[]).map(k => ({ key: k, label: k === "all" ? t("الكل", "All") : codeLabel(k, ar), count: scoped.filter(r => k === "all" || r.state === k).length }))} />}
        <div className="ms-auto"><Seg label={t("طريقة العرض", "View")} value={view} onChange={setView} options={[{ key: "board", label: t("لوحة", "Board"), icon: <Columns3 aria-hidden /> }, { key: "table", label: t("جدول", "Table"), icon: <List aria-hidden /> }]} /></div>
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !rows.length ? <div className="panel"><Empty title={t("لا توجد مهام بعد", "No tasks yet")} action={<Link className="btn btn-primary" href="/services">{t("إسناد طلب خدمة", "Assign a service request")}</Link>}>{t("تظهر المهام هنا بعد إسناد طلبات الخدمة للعاملين.", "Tasks appear here once service requests are assigned to workers.")}</Empty></div>
        : view === "board" ? (
          <div className="kanban">
            {COLUMNS.map(c => {
              const items = scoped.filter(r => r.state === c).sort((a, b) => (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || +new Date(a.scheduledAt) - +new Date(b.scheduledAt));
              return (
                <section key={c} className="kanban-col" aria-label={codeLabel(c, ar)}>
                  <header><Status code={c} /><span className="num subtle">{items.length}</span></header>
                  <div className="flex flex-col gap-2">
                    {items.length ? items.slice(0, c === "COMPLETED" ? 12 : 100).map(r => (
                      <Link key={r.id} href={`/tasks/${r.id}`} className="kanban-card">
                        <div className="flex items-start justify-between gap-2"><span className="font-semibold text-[13.5px]">{r.serviceName}</span>{r.priority && r.priority !== "NORMAL" && <Status code={r.priority} />}</div>
                        <div className="text-[12.5px] subtle">{r.ownerName} · {t("وحدة ", "Unit ")}{r.unitNumber ?? "—"}</div>
                        <div className="text-[12px]"><span className="block truncate">{r.workerName}</span><span className="block subtle num">{fmtDateTime(r.scheduledAt, ar)}</span></div>
                        {(r.beforePhotoUrl || r.afterPhotoUrl) && <div className="flex gap-1.5">{[r.beforePhotoUrl, r.afterPhotoUrl].filter(Boolean).map((u: string) => <img key={u} src={mediaSrc(u)!} alt="" className="w-10 h-10 rounded object-cover border border-line" />)}</div>}
                        {c === "COMPLETED" && r.ownerRating != null && <Stars value={r.ownerRating} />}
                      </Link>
                    )) : <p className="subtle text-[12.5px] px-1 py-3">{t("لا شيء هنا", "Nothing here")}</p>}
                    {c === "COMPLETED" && items.length > 12 && <button className="btn btn-ghost btn-sm" onClick={() => { setFilter("COMPLETED"); setView("table"); }}>{t(`عرض كل ${items.length}`, `Show all ${items.length}`)}</button>}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <Panel flush>
            <DataTable rows={visible} onRowClick={open} initialSort={{ key: "scheduledAt", dir: -1 }} empty={{ title: t("لا توجد مهام مطابقة", "No tasks match") }} columns={[
              { key: "serviceName", header: t("الخدمة", "Service"), render: r => <span className="cell-main">{r.serviceName}</span> },
              { key: "ownerName", header: t("المالك", "Owner") }, { key: "unitNumber", header: t("الوحدة", "Unit") }, { key: "workerName", header: t("العامل", "Worker") },
              { key: "scheduledAt", header: t("الموعد", "Scheduled"), render: r => fmtDateTime(r.scheduledAt, ar) }, { key: "endedAt", header: t("انتهى", "Finished"), render: r => fmtDateTime(r.endedAt, ar) },
              { key: "ownerRating", header: t("التقييم", "Rating"), render: r => <Stars value={r.ownerRating} /> }, { key: "state", header: t("الحالة", "Status"), render: r => <Status code={r.state} /> },
            ]} />
          </Panel>
        )}
    </>
  );
}
