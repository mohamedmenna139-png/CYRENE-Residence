"use client";
import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDateTime, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Alert, Chips, DL, Drawer, ErrorState, Field, Loading, PageHeader, Panel, Status, useAction } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

const SEVERITY_RANK: Record<string, number> = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

export default function ComplaintsPage() {
  const { t, ar } = useT();
  const q = useControl("complaints", { refetch: 30_000 });
  const [status, setStatus] = useState("active");
  const [direction, setDirection] = useState("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Row | null>(null);
  const [adding, setAdding] = useState(false);
  const rows = q.data?.rows ?? [];
  const dir = (r: Row) => r.direction ?? "FROM_OWNER";
  const test = (r: Row, s: string) => s === "all" || (s === "active" ? r.status !== "RESOLVED" : r.status === s);
  const visible = rows.filter(r => test(r, status) && (direction === "all" || dir(r) === direction) && matches(r, search, ["ownerName", "subject", "description", "assignedTo"]));
  return (
    <>
      <PageHeader title={t("الشكاوى", "Complaints")} description={t("الشكاوى المقدمة من الملاك أو المسجلة ضدهم، ومتابعتها حتى الحل. يصل إشعار للمالك عند كل تحديث.", "Complaints made by owners or recorded about them, followed through to resolution. The owner is notified at each update.")}
        actions={<>
          <ExportButtons title={t("سجل الشكاوى", "Complaints log")} file="cyrene-complaints" rows={visible} columns={[{ header: t("التاريخ", "Date"), value: r => fmtDateTime(r.createdAt, ar) }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("الاتجاه", "Direction"), value: r => codeLabel(dir(r), ar) }, { header: t("الموضوع", "Subject"), value: r => r.subject }, { header: t("التفاصيل", "Details"), value: r => r.description }, { header: t("الأهمية", "Severity"), value: r => (r.severity ? codeLabel(r.severity, ar) : "") }, { header: t("المسؤول", "Assigned to"), value: r => r.assignedTo }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }, { header: t("الرد", "Response"), value: r => r.response }]} />
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("تسجيل شكوى", "Log complaint")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("المالك أو الموضوع", "Owner or subject")} aria-label={t("بحث في الشكاوى", "Search complaints")} /></div>
        <Chips value={status} onChange={setStatus} items={[["active", t("تحتاج متابعة", "Needs follow-up")], ["OPEN", codeLabel("OPEN", ar)], ["IN_PROGRESS", codeLabel("IN_PROGRESS", ar)], ["RESOLVED", codeLabel("RESOLVED", ar)], ["all", t("الكل", "All")]].map(([key, label]) => ({ key, label, count: rows.filter(r => test(r, key)).length }))} />
        <select className="select w-auto" value={direction} onChange={e => setDirection(e.target.value)} aria-label={t("الاتجاه", "Direction")}><option value="all">{t("كل الاتجاهات", "Both directions")}</option><option value="FROM_OWNER">{codeLabel("FROM_OWNER", ar)}</option><option value="AGAINST_OWNER">{codeLabel("AGAINST_OWNER", ar)}</option></select>
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} onRowClick={setOpen} initialSort={{ key: "createdAt", dir: -1 }} empty={{ title: status === "active" ? t("لا توجد شكاوى تحتاج متابعة", "No complaints need follow-up") : t("لا توجد شكاوى", "No complaints") }} columns={[
            { key: "subject", header: t("الموضوع", "Subject"), render: r => <span><span className="cell-main">{r.subject}</span><span className="cell-sub line-clamp-1 max-w-[320px]">{r.description}</span></span> },
            { key: "ownerName", header: t("المالك", "Owner"), render: r => <Link className="hover:text-gold-ink" href={`/owners/${r.ownerId}`} onClick={e => e.stopPropagation()}>{r.ownerName}</Link> },
            { key: "direction", header: t("الاتجاه", "Direction"), value: dir, render: r => <Status code={dir(r)} /> },
            { key: "severity", header: t("الأهمية", "Severity"), value: r => SEVERITY_RANK[r.severity] ?? 9, render: r => r.severity ? <Status code={r.severity} /> : <span className="subtle">—</span> },
            { key: "createdAt", header: t("التاريخ", "Date"), render: r => fmtDateTime(r.createdAt, ar) }, { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          ]} />
        )}
      </Panel>
      {open && <ComplaintDrawer complaint={rows.find(r => r.id === open.id) ?? open} onClose={() => setOpen(null)} />}
      {adding && <RecordDrawer kind="complaints" defaults={{ status: "OPEN", direction: "FROM_OWNER", severity: "MEDIUM" }} title={t("تسجيل شكوى", "Log complaint")} onClose={() => setAdding(false)} />}
    </>
  );
}

function ComplaintDrawer({ complaint: c, onClose }: { complaint: Row; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [f, setF] = useState({ status: c.status, response: c.response ?? "", assignedTo: c.assignedTo ?? "" });
  const [tried, setTried] = useState(false);
  const needsResponse = f.status === "RESOLVED" && !f.response.trim();
  const save = async () => {
    setTried(true);
    if (needsResponse) return;
    const body = { ownerId: c.ownerId, subject: c.subject, description: c.description, direction: c.direction ?? "FROM_OWNER", severity: c.severity ?? "", status: f.status, response: f.response.trim(), assignedTo: f.assignedTo.trim() };
    if (await run(() => api.patch(`/control/complaints/${c.id}`, body), t("تم حفظ المتابعة وإبلاغ المالك", "Follow-up saved and owner notified"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Drawer title={c.subject} subtitle={c.ownerName} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إغلاق", "Close")}</button><button className="btn btn-primary" disabled={busy} onClick={save}>{t("حفظ المتابعة", "Save follow-up")}</button></>}>
      <div className="flex flex-col gap-5">
        <p className="whitespace-pre-wrap">{c.description}</p>
        <DL items={[[t("الاتجاه", "Direction"), <Status key="d" code={c.direction ?? "FROM_OWNER"} />], [t("الأهمية", "Severity"), c.severity ? <Status key="s" code={c.severity} /> : null], [t("التاريخ", "Date"), fmtDateTime(c.createdAt, ar)], [t("المالك", "Owner"), <Link key="o" className="hover:text-gold-ink" href={`/owners/${c.ownerId}`}>{c.ownerName}</Link>]]} />
        <div className="form-grid">
          <div className="form-section">{t("المتابعة", "Follow-up")}</div>
          <Field label={t("الحالة", "Status")}><select value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>{["OPEN", "IN_PROGRESS", "RESOLVED"].map(s => <option key={s} value={s}>{codeLabel(s, ar)}</option>)}</select></Field>
          <Field label={t("المسؤول", "Assigned to")}><input value={f.assignedTo} maxLength={250} onChange={e => setF({ ...f, assignedTo: e.target.value })} /></Field>
          <Field label={t("رد الإدارة / الحل", "Response / resolution")} wide required={f.status === "RESOLVED"} invalid={tried && needsResponse} hint={t("يراه المالك في التطبيق.", "The owner sees this in the app.")}><textarea rows={4} value={f.response} onChange={e => setF({ ...f, response: e.target.value })} /></Field>
          {tried && needsResponse && <div className="wide"><Alert tone="bad">{t("اكتب الحل قبل إغلاق الشكوى.", "Write the resolution before closing the complaint.")}</Alert></div>}
        </div>
      </div>
    </Drawer>
  );
}
