"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Pencil, Plus, Search } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDateTime, mediaSrc, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Chips, DL, Drawer, ErrorState, Field, Loading, Modal, PageHeader, Panel, Status, useAction } from "@/components/ui/kit";
import { FileInput, RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

const SEVERITY = ["LOW", "MEDIUM", "HIGH"];

export default function IncidentsPage() {
  const { t, ar } = useT();
  const q = useControl("incidents", { refetch: 30_000 });
  const [status, setStatus] = useState("open");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const [report, setReport] = useState(false);
  const rows = q.data?.rows ?? [];
  const test = (r: Row, s: string) => s === "all" || (s === "open" ? r.status !== "RESOLVED" : r.status === s);
  const visible = rows.filter(r => test(r, status) && matches(r, search, ["description", "location", "incidentType", "assignedTo"]));
  return (
    <>
      <PageHeader title={t("الحوادث", "Incidents")} description={t("البلاغات الأمنية من أفراد الأمن والإدارة، ومتابعتها حتى الإغلاق.", "Security reports from officers and management, followed through to resolution.")}
        actions={<>
          <ExportButtons title={t("سجل الحوادث", "Incident log")} file="cyrene-incidents" rows={visible} columns={[
            { header: t("التاريخ", "Date"), value: r => fmtDateTime(r.createdAt, ar) }, { header: t("الوصف", "Description"), value: r => r.description }, { header: t("الخطورة", "Severity"), value: r => codeLabel(r.severity, ar) },
            { header: t("الموقع", "Location"), value: r => r.location }, { header: t("النوع", "Type"), value: r => r.incidentType }, { header: t("المسؤول", "Assigned to"), value: r => r.assignedTo },
            { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }, { header: t("أُغلق", "Resolved"), value: r => fmtDateTime(r.resolvedAt, ar) }]} />
          <button className="btn btn-primary" onClick={() => setReport(true)}><Plus aria-hidden />{t("تسجيل حادث", "Report incident")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الوصف أو الموقع", "Description or location")} aria-label={t("بحث في الحوادث", "Search incidents")} /></div>
        <Chips value={status} onChange={setStatus} items={[["open", t("مفتوحة", "Open")], ["RESOLVED", t("مغلقة", "Resolved")], ["all", t("الكل", "All")]].map(([key, label]) => ({ key, label, count: rows.filter(r => test(r, key)).length }))} />
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} onRowClick={setOpen} initialSort={{ key: "createdAt", dir: -1 }} empty={{ title: status === "open" ? t("لا توجد حوادث مفتوحة", "No open incidents") : t("لا توجد حوادث", "No incidents") }} columns={[
            { key: "createdAt", header: t("التاريخ", "Date"), render: r => fmtDateTime(r.createdAt, ar) },
            { key: "description", header: t("الوصف", "Description"), render: r => <span><span className="cell-main line-clamp-1 max-w-[340px]">{r.description}</span>{r.location && <span className="cell-sub">{r.location}</span>}</span> },
            { key: "severity", header: t("الخطورة", "Severity"), value: r => SEVERITY.indexOf(r.severity), render: r => <Status code={r.severity} /> },
            { key: "reportedBy", header: t("أبلغ", "Reported by"), value: r => r.reportedByUser?.email, render: r => r.reportedByUser ? <span dir="ltr" className="text-[12.5px]">{r.reportedByUser.email}</span> : "—" },
            { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          ]} />
        )}
      </Panel>
      {open && <IncidentDrawer incident={rows.find(r => r.id === open.id) ?? open} onClose={() => setOpen(null)} />}
      {report && <ReportModal onClose={() => setReport(false)} />}
    </>
  );
}

function IncidentDrawer({ incident: r, onClose }: { incident: Row; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [notes, setNotes] = useState("");
  const [edit, setEdit] = useState(false);
  const resolve = async () => { if (await run(() => api.patch(`/security/incidents/${r.id}/resolve`, notes.trim() ? { resolutionNotes: notes.trim() } : {}), t("أُغلق الحادث", "Incident resolved"))) { await qc.invalidateQueries(); onClose(); } };
  return (
    <Drawer title={t("حادث ", "Incident ") + fmtDateTime(r.createdAt, ar)} onClose={onClose}
      footer={<><button className="btn" onClick={() => setEdit(true)}><Pencil aria-hidden />{t("بيانات المتابعة", "Follow-up details")}</button>{r.status !== "RESOLVED" && <button className="btn btn-ok" disabled={busy} onClick={resolve}><CheckCircle2 aria-hidden />{t("إغلاق الحادث", "Resolve incident")}</button>}</>}>
      <div className="flex flex-col gap-5">
        <p className="whitespace-pre-wrap">{r.description}</p>
        {mediaSrc(r.photoUrl) && <a href={mediaSrc(r.photoUrl)!} target="_blank" rel="noreferrer"><img src={mediaSrc(r.photoUrl)!} alt={t("صورة الحادث", "Incident photo")} className="w-full max-h-72 object-cover rounded-lg border border-line" /></a>}
        <DL items={[
          [t("الخطورة", "Severity"), <Status key="s" code={r.severity} />], [t("الحالة", "Status"), <Status key="st" code={r.status} />], [t("الموقع", "Location"), r.location], [t("النوع", "Type"), r.incidentType],
          [t("المسؤول", "Assigned to"), r.assignedTo], [t("أبلغ", "Reported by"), r.reportedByUser?.email ? <span dir="ltr">{r.reportedByUser.email}</span> : null], [t("ملاحظات المتابعة", "Follow-up notes"), r.notes],
          [t("ملاحظات الإغلاق", "Resolution notes"), r.resolutionNotes], [t("أُغلق", "Resolved"), r.resolvedAt ? fmtDateTime(r.resolvedAt, ar) : null],
        ]} />
        {r.status !== "RESOLVED" && <Field label={t("ملاحظات الإغلاق", "Resolution notes")}><textarea rows={3} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></Field>}
      </div>
      {edit && <RecordDrawer kind="incidents" row={r} title={t("بيانات المتابعة", "Follow-up details")} onClose={() => setEdit(false)} />}
    </Drawer>
  );
}

function ReportModal({ onClose }: { onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [f, setF] = useState({ description: "", severity: "MEDIUM", photoUrl: "" });
  const [tried, setTried] = useState(false);
  const save = async () => {
    setTried(true);
    if (!f.description.trim()) return;
    if (await run(() => api.post("/security/incidents", { description: f.description.trim(), severity: f.severity, ...(f.photoUrl ? { photoUrl: f.photoUrl } : {}) }), t("تم تسجيل الحادث", "Incident reported"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("تسجيل حادث", "Report an incident")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={save}>{t("تسجيل", "Report")}</button></>}>
      <div className="form-grid">
        <Field label={t("ماذا حدث؟", "What happened?")} required wide invalid={tried && !f.description.trim()}><textarea rows={4} maxLength={2000} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        <Field label={t("الخطورة", "Severity")}><select value={f.severity} onChange={e => setF({ ...f, severity: e.target.value })}>{SEVERITY.map(s => <option key={s} value={s}>{codeLabel(s, ar)}</option>)}</select></Field>
        <Field label={t("صورة (اختياري)", "Photo (optional)")} wide><FileInput value={f.photoUrl} accept="image/jpeg,image/png,image/webp" onChange={v => setF({ ...f, photoUrl: v })} /></Field>
      </div>
    </Modal>
  );
}
