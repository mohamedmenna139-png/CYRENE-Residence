"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { LayoutGrid, List, Plus, Search, Wrench } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDate, fmtDateTime, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Avatar, Badge, Chips, Empty, ErrorState, Loading, PageHeader, Panel, Seg, Stars, Status, Tabs } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons, ImportButton } from "@/components/data/ImportExport";

type Filter = "all" | "ACTIVE" | "ON_LEAVE" | "SUSPENDED" | "onDuty";
type Tab = "team" | "schedule" | "attendance";

export default function WorkersPage() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("team");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [adding, setAdding] = useState(false);
  const router = useRouter();
  return (
    <>
      <PageHeader title={t("فريق العمل", "Workforce")} description={t("العاملون وتخصصاتهم وأداؤهم، والورديات وسجل الحضور.", "Workers, their specialties and performance, shift schedules and attendance.")}
        actions={<><ImportButton kind="workers" /><button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة عامل", "Add worker")}</button></>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "team", label: t("العاملون", "Workers") }, { key: "schedule", label: t("جدول الورديات", "Shift schedule") }, { key: "attendance", label: t("الحضور والانصراف", "Attendance") }]} />
      <div className="mt-5">
        {tab === "team" && <Team />}
        {tab === "schedule" && <Schedule />}
        {tab === "attendance" && <Attendance />}
      </div>
      {(adding || newFlag) && <RecordDrawer kind="workers" title={t("إضافة عامل", "Add worker")} onClose={() => { setAdding(false); setNewFlag(null); }} onSaved={id => router.push(`/workers/${id}`)} />}
    </>
  );
}

function Team() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useControl("workers");
  const [view, setView] = useState<"cards" | "table">("cards");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const rows = q.data?.rows ?? [];
  const test = (r: Row, f: Filter) => f === "all" || (f === "onDuty" ? r.onDuty : r.status === f);
  const visible = useMemo(() => rows.filter(r => test(r, filter) && matches(r, search, ["fullName", "code", "specialty", "phone", "email", "department"])), [rows, filter, search]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الاسم أو الرقم الوظيفي أو التخصص", "Name, employee no. or specialty")} aria-label={t("بحث في العاملين", "Search workers")} /></div>
        <Chips value={filter} onChange={setFilter} items={([["all", t("الكل", "All")], ["onDuty", t("في الخدمة الآن", "On duty now")], ["ACTIVE", t("نشط", "Active")], ["ON_LEAVE", t("في إجازة", "On leave")], ["SUSPENDED", t("موقوف", "Suspended")]] as [Filter, string][]).map(([key, label]) => ({ key, label, count: rows.filter(r => test(r, key)).length }))} />
        <div className="ms-auto flex gap-2">
          <ExportButtons title={t("سجل العاملين", "Workforce register")} file="cyrene-workers" rows={visible} columns={[
            { header: t("الرقم الوظيفي", "Employee no."), value: r => r.code }, { header: t("الاسم", "Name"), value: r => r.fullName }, { header: t("التخصص", "Specialty"), value: r => r.specialty },
            { header: t("الهاتف", "Phone"), value: r => r.phone }, { header: t("مهام مكتملة", "Completed tasks"), value: r => r.completedTasks }, { header: t("متوسط التقييم", "Average rating"), value: r => r.rating },
            { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }]} />
          <Seg label={t("طريقة العرض", "View")} value={view} onChange={setView} options={[{ key: "cards", label: t("بطاقات", "Cards"), icon: <LayoutGrid aria-hidden /> }, { key: "table", label: t("جدول", "Table"), icon: <List aria-hidden /> }]} />
        </div>
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !visible.length ? <div className="panel"><Empty icon={Wrench} title={rows.length ? t("لا يوجد عاملون مطابقون", "No workers match") : t("لا يوجد عاملون مسجلون", "No workers registered")} /></div>
        : view === "cards" ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visible.map(r => (
              <Link key={r.id} href={`/workers/${r.id}`} className="panel p-4 flex flex-col gap-3 hover:border-gold/60 transition-colors">
                <div className="flex items-center gap-3">
                  <Avatar name={r.fullName} url={r.profilePhotoUrl} size={48} />
                  <div className="min-w-0 flex-1"><div className="font-semibold truncate">{r.fullName}</div><div className="text-[12.5px] subtle truncate">{r.specialty}{r.code ? ` · ${r.code}` : ""}</div></div>
                  {r.onDuty ? <Badge tone="ok">{t("في الخدمة", "On duty")}</Badge> : <Status code={r.status} />}
                </div>
                <div className="flex items-center justify-between text-[13px]"><span>{t(`${r.completedTasks} مهمة مكتملة`, `${r.completedTasks} completed`)}</span><Stars value={r.rating} /></div>
              </Link>
            ))}
          </div>
        ) : (
          <Panel flush>
            <DataTable rows={visible} onRowClick={r => router.push(`/workers/${r.id}`)} initialSort={{ key: "fullName", dir: 1 }} columns={[
              { key: "fullName", header: t("العامل", "Worker"), render: r => <span className="flex items-center gap-3"><Avatar name={r.fullName} url={r.profilePhotoUrl} size={34} /><span><span className="cell-main">{r.fullName}</span><span className="cell-sub">{r.code ?? ""}</span></span></span> },
              { key: "specialty", header: t("التخصص", "Specialty") }, { key: "phone", header: t("الهاتف", "Phone"), render: r => <span dir="ltr">{r.phone ?? "—"}</span> },
              { key: "completedTasks", header: t("مكتملة", "Completed"), num: true }, { key: "rating", header: t("التقييم", "Rating"), render: r => <Stars value={r.rating} /> },
              { key: "onDuty", header: t("الآن", "Now"), value: r => (r.onDuty ? 1 : 0), render: r => r.onDuty ? <Badge tone="ok">{t("في الخدمة", "On duty")}</Badge> : <span className="subtle">—</span> },
              { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
            ]} />
          </Panel>
        )}
    </>
  );
}

function Schedule() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useQuery({ queryKey: ["workforce", "shifts"], queryFn: () => api.get<Row[]>("/workforce/shifts") });
  const [when, setWhen] = useState<"upcoming" | "past">("upcoming");
  const now = Date.now();
  const rows = (q.data ?? []).filter(s => (when === "upcoming" ? +new Date(s.endsAt) >= now : +new Date(s.endsAt) < now));
  return (
    <Panel flush title={t("الورديات المجدولة", "Scheduled shifts")} description={t("تُجدول الوردية من ملف العامل.", "Shifts are scheduled from a worker's profile.")}
      actions={<Seg label={t("الفترة", "Period")} value={when} onChange={setWhen} options={[{ key: "upcoming", label: t("القادمة والجارية", "Upcoming and current") }, { key: "past", label: t("السابقة", "Past") }]} />}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={rows} onRowClick={s => router.push(`/workers/${s.worker.id}`)} initialSort={{ key: "startsAt", dir: when === "upcoming" ? 1 : -1 }} empty={{ title: when === "upcoming" ? t("لا توجد ورديات قادمة", "No upcoming shifts") : t("لا توجد ورديات سابقة", "No past shifts") }} columns={[
          { key: "worker", header: t("العامل", "Worker"), value: s => s.worker.fullName, render: s => <span><span className="cell-main">{s.worker.fullName}</span><span className="cell-sub">{s.worker.specialty}</span></span> },
          { key: "day", header: t("اليوم", "Day"), value: s => s.startsAt, render: s => fmtDate(s.startsAt, ar) }, { key: "startsAt", header: t("من", "From"), render: s => fmtDateTime(s.startsAt, ar) },
          { key: "endsAt", header: t("إلى", "To"), render: s => fmtDateTime(s.endsAt, ar) }, { key: "notes", header: t("ملاحظات", "Notes"), render: s => s.notes ?? "—" },
        ]} />
      )}
    </Panel>
  );
}

function Attendance() {
  const { t, ar } = useT();
  const q = useControl("attendance");
  const rows = q.data?.rows ?? [];
  const hours = (r: Row) => (r.checkOutAt ? Math.round(((+new Date(r.checkOutAt) - +new Date(r.checkInAt)) / 3600000) * 10) / 10 : null);
  return (
    <Panel flush title={t("سجل الحضور", "Attendance log")} description={t("يسجله العامل من تطبيق العاملين، ولا يُعدَّل من لوحة الإدارة.", "Recorded by workers in the worker app; it can't be edited from the admin panel.")}
      actions={<ExportButtons title={t("سجل الحضور", "Attendance log")} file="cyrene-attendance" rows={rows} columns={[{ header: t("العامل", "Worker"), value: r => r.workerName }, { header: t("الحضور", "Check-in"), value: r => fmtDateTime(r.checkInAt, ar) }, { header: t("الانصراف", "Check-out"), value: r => fmtDateTime(r.checkOutAt, ar) }, { header: t("الساعات", "Hours"), value: hours }]} />}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={rows} initialSort={{ key: "checkInAt", dir: -1 }} empty={{ title: t("لا توجد تسجيلات حضور", "No attendance records") }} columns={[
          { key: "workerName", header: t("العامل", "Worker"), render: r => <Link className="cell-main hover:text-gold-ink" href={`/workers/${r.workerId}`}>{r.workerName}</Link> },
          { key: "checkInAt", header: t("الحضور", "Check-in"), render: r => fmtDateTime(r.checkInAt, ar) },
          { key: "checkOutAt", header: t("الانصراف", "Check-out"), render: r => r.checkOutAt ? fmtDateTime(r.checkOutAt, ar) : <Badge tone="ok">{t("في الخدمة", "On duty")}</Badge> },
          { key: "hours", header: t("الساعات", "Hours"), num: true, value: hours, render: r => hours(r) ?? "—" },
        ]} />
      )}
    </Panel>
  );
}
