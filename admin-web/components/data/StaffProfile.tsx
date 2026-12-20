"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Mail, Pencil, Phone, Printer, Wrench } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAdmin, useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDate, fmtDateTime, fmtNumber, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, DL, ErrorState, Field, Loading, Modal, Panel, Stars, Status, Tabs, useAction } from "@/components/ui/kit";
import { AccountPanel, Documents, PhotoAvatar, Section, type Account } from "@/components/data/Profile";
import { RecordDrawer } from "@/components/data/RecordDrawer";

type Kind = "workers" | "security-staff";
type P = { kind: Kind; person: Row; account: Account; onDuty: boolean; performance: Row; tasks?: Row[]; attendance?: Row[]; shifts: Row[]; patrols?: Row[]; incidents?: Row[]; emergencies?: Row[] };
type Tab = "overview" | "tasks" | "attendance" | "shifts" | "patrols" | "incidents" | "documents" | "account";
const hoursBetween = (a?: string | null, b?: string | null) => (a && b ? Math.round(((+new Date(b) - +new Date(a)) / 3600000) * 10) / 10 : null);

export function StaffProfile({ kind, id }: { kind: Kind; id: string }) {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useAdmin<P>(`staff/${kind}/${id}`);
  const list = useControl(kind);
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [shift, setShift] = useState(false);
  const [employment, setEmployment] = useState(false);
  if (q.isLoading) return <div className="panel"><Loading rows={8} /></div>;
  if (q.isError || !q.data) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const { person: s, account, performance: perf } = q.data;
  const worker = kind === "workers";
  const row = list.data?.rows.find(r => r.id === id);
  const n = (v: unknown, d = 0) => fmtNumber(v, ar, d);
  const back = worker ? { href: "/workers", label: t("فريق العمل", "Workforce") } : { href: "/security", label: t("مركز الأمن", "Security centre") };
  const tabs: { key: Tab; label: string; count?: number }[] = worker
    ? [{ key: "overview", label: t("نظرة عامة", "Overview") }, { key: "tasks", label: t("المهام", "Tasks"), count: q.data.tasks?.length }, { key: "attendance", label: t("الحضور", "Attendance"), count: q.data.attendance?.length }, { key: "shifts", label: t("الورديات", "Shifts"), count: q.data.shifts.length }, { key: "documents", label: t("المستندات", "Documents") }, { key: "account", label: t("الحساب", "Account") }]
    : [{ key: "overview", label: t("نظرة عامة", "Overview") }, { key: "shifts", label: t("الورديات", "Shifts"), count: q.data.shifts.length }, { key: "patrols", label: t("الدوريات", "Patrols"), count: q.data.patrols?.length }, { key: "incidents", label: t("الحوادث والطوارئ", "Incidents and emergencies"), count: (q.data.incidents?.length ?? 0) + (q.data.emergencies?.length ?? 0) }, { key: "documents", label: t("المستندات", "Documents") }, { key: "account", label: t("الحساب", "Account") }];
  return (
    <>
      <nav className="crumbs no-print"><Link href={back.href}>{back.label}</Link><span>/</span><span>{s.fullName}</span></nav>
      <div className="profile-head mb-5">
        <PhotoAvatar kind={kind} id={s.id} name={s.fullName} url={s.profilePhotoUrl} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><h1>{s.fullName}</h1><Status code={worker ? s.status : account.status} />{q.data.onDuty ? <Badge tone="ok">{t("في الخدمة الآن", "On duty now")}</Badge> : <Badge plain>{t("خارج الخدمة", "Off duty")}</Badge>}</div>
          <div className="profile-meta">
            <span>{s.code ? t("الرقم الوظيفي ", "Employee no. ") + s.code : t("بدون رقم وظيفي", "No employee number")}</span>
            <span>{worker ? <><Wrench aria-hidden />{s.specialty}</> : t("فرد أمن", "Security officer")}{s.jobTitle ? ` · ${s.jobTitle}` : ""}</span>
            {account.phone && <span><Phone aria-hidden /><span dir="ltr">{account.phone}</span></span>}
            <span><Mail aria-hidden /><span dir="ltr">{account.email}</span></span>
          </div>
        </div>
        <div className="toolbar no-print">
          <button className="btn" onClick={() => window.print()}><Printer aria-hidden />{t("طباعة", "Print")}</button>
          {worker && <button className="btn" onClick={() => setEmployment(true)}>{t("الحالة الوظيفية والمهارات", "Employment and skills")}</button>}
          {worker && <button className="btn" onClick={() => setShift(true)} disabled={s.status !== "ACTIVE"}><CalendarPlus aria-hidden />{t("جدولة وردية", "Schedule shift")}</button>}
          <button className="btn btn-primary" disabled={!row} onClick={() => setEditing(true)}><Pencil aria-hidden />{t("تعديل البيانات", "Edit details")}</button>
        </div>
      </div>
      {worker ? (
        <div className="ledger mb-5" style={{ "--cols": 5 } as React.CSSProperties}>
          <button className="text-start" onClick={() => setTab("tasks")}><span className="caption">{t("مهام مكتملة", "Completed tasks")}</span><span className="figure">{n(perf.completed)}</span><span className="note">{t(`من ${perf.assigned} مهمة`, `of ${perf.assigned} assigned`)}</span></button>
          <button className="text-start" onClick={() => setTab("tasks")}><span className="caption">{t("مهام جارية", "Active tasks")}</span><span className="figure">{n(perf.active)}</span><span className="note">{t(`${perf.awaitingApproval} بانتظار الاعتماد`, `${perf.awaitingApproval} awaiting approval`)}</span></button>
          <div><span className="caption">{t("متوسط التقييم", "Average rating")}</span><span className="figure">{perf.averageRating ?? "—"}</span><span className="note">{t(`من ${perf.ratedTasks} تقييم`, `from ${perf.ratedTasks} ratings`)}</span></div>
          <div><span className="caption">{t("متوسط مدة المهمة", "Average job time")}</span><span className="figure">{perf.averageHours != null ? t(`${n(perf.averageHours, 1)} س`, `${n(perf.averageHours, 1)} h`) : "—"}</span><span className="note">{t(`أعيدت للتعديل ${perf.returned}`, `${perf.returned} returned for rework`)}</span></div>
          <button className="text-start" onClick={() => setTab("attendance")}><span className="caption">{t("ساعات آخر 30 يومًا", "Hours, last 30 days")}</span><span className="figure">{n(perf.hoursLast30Days, 1)}</span></button>
        </div>
      ) : (
        <div className="ledger mb-5" style={{ "--cols": 5 } as React.CSSProperties}>
          <button className="text-start" onClick={() => setTab("shifts")}><span className="caption">{t("الورديات", "Shifts")}</span><span className="figure">{n(perf.shifts)}</span><span className="note">{t(`${n(perf.shiftHours, 1)} ساعة`, `${n(perf.shiftHours, 1)} hours`)}</span></button>
          <button className="text-start" onClick={() => setTab("patrols")}><span className="caption">{t("الدوريات", "Patrols")}</span><span className="figure">{n(perf.patrols)}</span></button>
          <div><span className="caption">{t("زيارات نقاط التفتيش", "Checkpoint visits")}</span><span className="figure">{n(perf.checkpointVisits)}</span></div>
          <button className="text-start" onClick={() => setTab("incidents")}><span className="caption">{t("حوادث أبلغ عنها", "Incidents reported")}</span><span className="figure">{n(perf.incidentsReported)}</span></button>
          <button className="text-start" onClick={() => setTab("incidents")}><span className="caption">{t("طوارئ استجاب لها", "Emergencies handled")}</span><span className="figure">{n(perf.emergenciesHandled)}</span></button>
        </div>
      )}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="mt-5 flex flex-col gap-5">
        {tab === "overview" && <div className="grid gap-5 lg:grid-cols-2">
          <Panel title={t("البيانات الشخصية", "Personal information")}>
            <DL cols={2} items={[
              [t("الاسم الكامل", "Full name"), s.fullName], [t("الرقم القومي / جواز السفر", "National ID / passport"), s.nationalId], [t("الجنسية", "Nationality"), s.nationality],
              [t("تاريخ الميلاد", "Date of birth"), s.birthDate ? `${fmtDate(s.birthDate, ar)}${s.age != null ? t(` (${s.age} سنة)`, ` (age ${s.age})`) : ""}` : null], [t("النوع", "Gender"), s.gender ? codeLabel(s.gender, ar) : null],
              [t("العنوان", "Address"), s.address], [t("رقم الطوارئ", "Emergency contact"), s.emergencyContact ? <span dir="ltr">{s.emergencyContact}</span> : null], [t("ملاحظات", "Notes"), s.notes],
            ]} />
          </Panel>
          <Panel title={t("بيانات العمل", "Employment")}>
            <DL cols={2} items={[
              [t("الرقم الوظيفي", "Employee number"), s.code], [t("القسم", "Department"), s.department], [t("الوظيفة", "Job title"), s.jobTitle], [t("المشرف", "Supervisor"), s.supervisor],
              [t("تاريخ التعيين", "Hire date"), s.hireDate ? fmtDate(s.hireDate, ar) : null],
              ...(worker ? [[t("التخصص", "Specialty"), s.specialty], [t("المهارات", "Skills"), s.skills?.length ? <span className="flex flex-wrap gap-1">{s.skills.map((x: string) => <Badge key={x} plain>{x}</Badge>)}</span> : null], [t("الحالة الوظيفية", "Employment status"), <Status key="st" code={s.status} />]] as [string, React.ReactNode][] : []),
            ]} />
          </Panel>
        </div>}
        {tab === "tasks" && <Section title={t("المهام المسندة", "Assigned tasks")}>
          <DataTable rows={q.data.tasks ?? []} onRowClick={r => router.push(`/tasks/${r.id}`)} initialSort={{ key: "scheduledAt", dir: -1 }} empty={{ title: t("لم تُسند مهام لهذا العامل", "No tasks assigned to this worker") }} columns={[
            { key: "service", header: t("الخدمة", "Service"), render: r => <span className="cell-main">{r.service}</span> }, { key: "owner", header: t("المالك", "Owner"), value: r => r.owner.fullName, render: r => r.owner.fullName },
            { key: "unit", header: t("الوحدة", "Unit") }, { key: "scheduledAt", header: t("الموعد", "Scheduled"), render: r => fmtDateTime(r.scheduledAt, ar) },
            { key: "duration", header: t("المدة (س)", "Hours"), num: true, value: r => hoursBetween(r.startedAt, r.endedAt), render: r => hoursBetween(r.startedAt, r.endedAt) ?? "—" },
            { key: "ownerRating", header: t("التقييم", "Rating"), render: r => <Stars value={r.ownerRating} /> }, { key: "state", header: t("الحالة", "Status"), render: r => <Status code={r.state} /> },
          ]} />
        </Section>}
        {tab === "attendance" && <Section title={t("سجل الحضور والانصراف", "Attendance log")}>
          <DataTable rows={q.data.attendance ?? []} initialSort={{ key: "checkInAt", dir: -1 }} empty={{ title: t("لا توجد تسجيلات حضور", "No attendance records"), body: t("يسجل العامل حضوره من تطبيق العاملين.", "Workers check in from the worker app.") }} columns={[
            { key: "checkInAt", header: t("الحضور", "Check-in"), render: a => fmtDateTime(a.checkInAt, ar) }, { key: "checkOutAt", header: t("الانصراف", "Check-out"), render: a => a.checkOutAt ? fmtDateTime(a.checkOutAt, ar) : <Badge tone="ok">{t("في الخدمة", "On duty")}</Badge> },
            { key: "hours", header: t("الساعات", "Hours"), num: true, value: a => hoursBetween(a.checkInAt, a.checkOutAt), render: a => hoursBetween(a.checkInAt, a.checkOutAt) ?? "—" },
          ]} />
        </Section>}
        {tab === "shifts" && <Section title={t("الورديات", "Shifts")} actions={worker ? <button className="btn btn-sm btn-primary" disabled={s.status !== "ACTIVE"} onClick={() => setShift(true)}><CalendarPlus aria-hidden />{t("جدولة وردية", "Schedule shift")}</button> : undefined}>
          <DataTable rows={q.data.shifts} empty={{ title: t("لا توجد ورديات", "No shifts"), body: worker ? undefined : t("يبدأ فرد الأمن ورديته ويسلّمها من تطبيق الأمن.", "Security officers start and hand over shifts from the security app.") }} columns={worker ? [
            { key: "startsAt", header: t("من", "From"), render: x => fmtDateTime(x.startsAt, ar) }, { key: "endsAt", header: t("إلى", "To"), render: x => fmtDateTime(x.endsAt, ar) },
            { key: "hours", header: t("الساعات", "Hours"), num: true, value: x => hoursBetween(x.startsAt, x.endsAt), render: x => hoursBetween(x.startsAt, x.endsAt) }, { key: "notes", header: t("ملاحظات", "Notes"), render: x => x.notes ?? "—" },
          ] : [
            { key: "startedAt", header: t("بدأت", "Started"), render: x => fmtDateTime(x.startedAt, ar) }, { key: "endedAt", header: t("انتهت", "Ended"), render: x => x.endedAt ? fmtDateTime(x.endedAt, ar) : <Badge tone="ok">{t("جارية", "In progress")}</Badge> },
            { key: "hours", header: t("الساعات", "Hours"), num: true, value: x => hoursBetween(x.startedAt, x.endedAt), render: x => hoursBetween(x.startedAt, x.endedAt) ?? "—" }, { key: "handoverNotes", header: t("ملاحظات التسليم", "Handover notes"), render: x => x.handoverNotes ?? "—" },
          ]} />
        </Section>}
        {tab === "patrols" && <Section title={t("الدوريات", "Patrols")}>
          <DataTable rows={q.data.patrols ?? []} empty={{ title: t("لا توجد دوريات", "No patrols") }} columns={[
            { key: "startedAt", header: t("بدأت", "Started"), render: x => fmtDateTime(x.startedAt, ar) }, { key: "endedAt", header: t("انتهت", "Ended"), render: x => fmtDateTime(x.endedAt, ar) },
            { key: "visits", header: t("نقاط التفتيش", "Checkpoints"), num: true }, { key: "status", header: t("الحالة", "Status"), render: x => <Status code={x.status} /> }, { key: "notes", header: t("ملاحظات", "Notes"), render: x => x.notes ?? "—" },
          ]} />
        </Section>}
        {tab === "incidents" && <>
          <Section title={t("حوادث أبلغ عنها", "Incidents reported")}>
            <DataTable rows={q.data.incidents ?? []} onRowClick={() => router.push("/incidents")} empty={{ title: t("لا توجد حوادث", "No incidents") }} columns={[
              { key: "createdAt", header: t("التاريخ", "Date"), render: x => fmtDateTime(x.createdAt, ar) }, { key: "description", header: t("الوصف", "Description"), render: x => <span className="line-clamp-2">{x.description}</span> },
              { key: "severity", header: t("الخطورة", "Severity"), render: x => <Status code={x.severity} /> }, { key: "status", header: t("الحالة", "Status"), render: x => <Status code={x.status} /> },
            ]} />
          </Section>
          <Section title={t("طوارئ استجاب لها", "Emergencies handled")}>
            <DataTable rows={q.data.emergencies ?? []} onRowClick={() => router.push("/emergencies")} empty={{ title: t("لا توجد بلاغات طوارئ", "No emergencies") }} columns={[
              { key: "createdAt", header: t("التاريخ", "Date"), render: x => fmtDateTime(x.createdAt, ar) }, { key: "category", header: t("النوع", "Type"), render: x => codeLabel(x.category, ar) },
              { key: "location", header: t("الموقع", "Location") }, { key: "status", header: t("الحالة", "Status"), render: x => <Status code={x.status} /> },
            ]} />
          </Section>
        </>}
        {tab === "documents" && <Panel title={t("المستندات", "Documents")} actions={<button className="btn btn-sm" disabled={!row} onClick={() => setEditing(true)}>{t("رفع أو تغيير", "Upload or replace")}</button>}>
          <Documents docs={[{ label: t("الصورة الشخصية", "Profile photo"), url: s.profilePhotoUrl }, { label: t("ملف الموظف", "Employee document"), url: s.documentUrl }]} empty={t("لا توجد مستندات مرفوعة", "No documents uploaded")} />
        </Panel>}
        {tab === "account" && <AccountPanel kind={kind} id={s.id} account={account} />}
      </div>
      {editing && row && <RecordDrawer kind={kind} row={row} title={t("تعديل البيانات", "Edit details")} onClose={() => setEditing(false)} />}
      {shift && <ShiftModal workerId={s.id} name={s.fullName} onClose={() => setShift(false)} />}
      {employment && <EmploymentModal worker={s} onClose={() => setEmployment(false)} />}
    </>
  );
}

function ShiftModal({ workerId, name, onClose }: { workerId: string; name: string; onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [startsAt, setStart] = useState("");
  const [endsAt, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const bad = !startsAt || !endsAt || endsAt <= startsAt;
  const save = async () => {
    setTried(true);
    if (bad) return;
    if (await run(() => api.post("/workforce/shifts", { workerId, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), ...(notes.trim() ? { notes: notes.trim() } : {}) }), t("تمت جدولة الوردية", "Shift scheduled"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("جدولة وردية لـ ", "Schedule a shift for ") + name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={save}>{t("جدولة", "Schedule")}</button></>}>
      <div className="form-grid">
        <Field label={t("بداية الوردية", "Shift start")} required invalid={tried && !startsAt}><input type="datetime-local" value={startsAt} onChange={e => setStart(e.target.value)} /></Field>
        <Field label={t("نهاية الوردية", "Shift end")} required invalid={tried && bad} hint={tried && startsAt && endsAt && endsAt <= startsAt ? t("النهاية بعد البداية", "End must be after start") : undefined}><input type="datetime-local" value={endsAt} onChange={e => setEnd(e.target.value)} /></Field>
        <Field label={t("ملاحظات", "Notes")} wide><textarea rows={2} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/** Employment status (active / on leave) and skills go through the workforce API; account suspension stays on the Account tab. */
function EmploymentModal({ worker, onClose }: { worker: Row; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [status, setStatus] = useState<string>(worker.status === "ON_LEAVE" ? "ON_LEAVE" : "ACTIVE");
  const [skills, setSkills] = useState<string>((worker.skills ?? []).join("، "));
  const save = async () => {
    const list = [...new Set(skills.split(/[,،\n]/).map(x => x.trim()).filter(Boolean))];
    if (await run(() => api.patch(`/workforce/workers/${worker.id}`, { status, skills: list }), t("تم حفظ بيانات العمل", "Employment details saved"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("الحالة الوظيفية والمهارات", "Employment and skills")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy || worker.status === "SUSPENDED"} onClick={save}>{t("حفظ", "Save")}</button></>}>
      <div className="form-grid">
        {worker.status === "SUSPENDED" ? <p className="wide subtle">{t("الحساب موقوف. أعد تفعيله من تبويب «الحساب» أولًا.", "This account is suspended. Reactivate it from the Account tab first.")}</p> : (
          <Field label={t("الحالة الوظيفية", "Employment status")} wide hint={t("العامل في إجازة لا تُسند له مهام جديدة.", "Workers on leave can't receive new tasks.")}>
            <select value={status} onChange={e => setStatus(e.target.value)}>{["ACTIVE", "ON_LEAVE"].map(s => <option key={s} value={s}>{codeLabel(s, ar)}</option>)}</select>
          </Field>
        )}
        <Field label={t("المهارات", "Skills")} wide hint={t("افصل بين المهارات بفاصلة.", "Separate skills with commas.")}><textarea rows={2} value={skills} onChange={e => setSkills(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}
