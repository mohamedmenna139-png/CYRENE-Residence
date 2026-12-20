"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BellRing, CheckCircle2, Plus } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDateTime, fmtRelative, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Alert, Chips, Empty, ErrorState, Field, Loading, Modal, PageHeader, Panel, Status, useAction, useFeedback } from "@/components/ui/kit";
import { ExportButtons } from "@/components/data/ImportExport";

const CATEGORIES = ["MEDICAL", "FIRE", "SECURITY", "OTHER"];

export default function EmergenciesPage() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const q = useControl("emergencies", { refetch: 15_000 });
  const [filter, setFilter] = useState("all");
  const [create, setCreate] = useState(false);
  const rows = q.data?.rows ?? [];
  const active = rows.filter(r => r.status !== "RESOLVED").sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  const history = rows.filter(r => filter === "all" || r.status === filter);
  const step = async (r: Row, action: "acknowledge" | "resolve") => {
    if (action === "resolve" && !await confirm({ title: t("إغلاق البلاغ؟", "Close this report?"), body: t("يُسجَّل البلاغ كمحلول بوقت الآن.", "The report is recorded as resolved at the current time."), confirm: t("إغلاق البلاغ", "Close report") })) return;
    if (await run(() => api.patch(`/management/emergencies/${r.id}/${action}`), action === "acknowledge" ? t("تم استلام البلاغ", "Report acknowledged") : t("أُغلق البلاغ", "Report closed"))) await qc.invalidateQueries();
  };
  const who = (u?: Row | null) => (u ? <span dir="ltr" className="text-[12.5px]">{u.email}</span> : "—");
  return (
    <>
      <PageHeader title={t("الطوارئ", "Emergencies")} description={t("بلاغات الطوارئ من الملاك والأمن. يُستلم البلاغ أولًا ثم يُغلق بعد التعامل معه.", "Emergency reports from owners and security. Acknowledge a report first, then close it once handled.")}
        actions={<>
          <ExportButtons title={t("سجل الطوارئ", "Emergency log")} file="cyrene-emergencies" rows={history} columns={[{ header: t("النوع", "Type"), value: r => codeLabel(r.category, ar) }, { header: t("الموقع", "Location"), value: r => r.location }, { header: t("الوصف", "Description"), value: r => r.description }, { header: t("المبلغ", "Reported by"), value: r => r.reporter?.email }, { header: t("وقت البلاغ", "Reported"), value: r => fmtDateTime(r.createdAt, ar) }, { header: t("الاستلام", "Acknowledged"), value: r => fmtDateTime(r.acknowledgedAt, ar) }, { header: t("الإغلاق", "Resolved"), value: r => fmtDateTime(r.resolvedAt, ar) }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }]} />
          <button className="btn btn-primary" onClick={() => setCreate(true)}><Plus aria-hidden />{t("تسجيل بلاغ", "Log a report")}</button>
        </>} />
      <Alert tone="warn">{t("هذه بلاغات مسجلة داخل النظام وليست بديلًا عن الاتصال المباشر بالأمن أو الإسعاف أو الحماية المدنية.", "These are reports recorded in the system, not a replacement for calling security, ambulance or civil defence directly.")}</Alert>
      <section className="mt-5 mb-6">
        <h2 className="text-[16px] font-semibold mb-3">{t("بلاغات مفتوحة", "Open reports")}</h2>
        {q.isLoading ? <div className="panel"><Loading rows={2} /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
          : !active.length ? <div className="panel"><Empty icon={CheckCircle2} title={t("لا توجد بلاغات مفتوحة", "No open reports")} /></div> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {active.map(r => (
                <article key={r.id} className={`panel p-4 flex flex-col gap-3 border-s-4 ${r.status === "OPEN" ? "border-s-bad" : "border-s-warn"}`}>
                  <div className="flex items-start justify-between gap-2"><span className="font-semibold flex items-center gap-2"><BellRing size={16} className="text-bad" aria-hidden />{codeLabel(r.category, ar)}</span><Status code={r.status} /></div>
                  <div className="text-[13.5px]"><b>{r.location}</b><p className="mt-1 whitespace-pre-wrap text-muted">{r.description}</p></div>
                  <div className="text-[12.5px] subtle">{fmtRelative(r.createdAt, ar)} · {r.reporter?.email}{r.responder ? <> · {t("استلمه ", "acknowledged by ")}{r.responder.email}</> : null}</div>
                  {r.status === "OPEN" ? <button className="btn btn-danger self-start" disabled={busy} onClick={() => step(r, "acknowledge")}>{t("استلام البلاغ", "Acknowledge")}</button>
                    : <button className="btn btn-ok self-start" disabled={busy} onClick={() => step(r, "resolve")}><CheckCircle2 aria-hidden />{t("إغلاق البلاغ", "Close report")}</button>}
                </article>
              ))}
            </div>
          )}
      </section>
      <Panel flush title={t("كل البلاغات", "All reports")} actions={<Chips value={filter} onChange={setFilter} items={[["all", t("الكل", "All")], ["OPEN", codeLabel("OPEN", ar)], ["ACKNOWLEDGED", codeLabel("ACKNOWLEDGED", ar)], ["RESOLVED", codeLabel("RESOLVED", ar)]].map(([key, label]) => ({ key, label, count: rows.filter(r => key === "all" || r.status === key).length }))} />}>
        <DataTable rows={history} initialSort={{ key: "createdAt", dir: -1 }} empty={{ title: t("لا توجد بلاغات", "No reports") }} columns={[
          { key: "createdAt", header: t("وقت البلاغ", "Reported"), render: r => fmtDateTime(r.createdAt, ar) }, { key: "category", header: t("النوع", "Type"), render: r => codeLabel(r.category, ar) },
          { key: "location", header: t("الموقع", "Location") }, { key: "reporter", header: t("المبلغ", "Reported by"), value: r => r.reporter?.email, render: r => who(r.reporter) },
          { key: "responder", header: t("استلمه", "Acknowledged by"), value: r => r.responder?.email, render: r => who(r.responder) },
          { key: "resolvedAt", header: t("أُغلق", "Closed"), render: r => fmtDateTime(r.resolvedAt, ar) }, { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
        ]} />
      </Panel>
      {create && <CreateModal onClose={() => setCreate(false)} />}
    </>
  );
}

function CreateModal({ onClose }: { onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const [f, setF] = useState({ category: "SECURITY", location: "", description: "" });
  const [tried, setTried] = useState(false);
  const save = async () => {
    setTried(true);
    if (!f.location.trim() || !f.description.trim()) return;
    if (await run(() => api.post("/management/emergencies", { category: f.category, location: f.location.trim(), description: f.description.trim() }), t("تم تسجيل البلاغ", "Report logged"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("تسجيل بلاغ طوارئ", "Log an emergency report")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-danger" disabled={busy} onClick={save}>{t("تسجيل البلاغ", "Log report")}</button></>}>
      <div className="form-grid">
        <Field label={t("النوع", "Type")} required><select value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(c => <option key={c} value={c}>{codeLabel(c, ar)}</option>)}</select></Field>
        <Field label={t("الموقع", "Location")} required invalid={tried && !f.location.trim()}><input value={f.location} maxLength={250} onChange={e => setF({ ...f, location: e.target.value })} /></Field>
        <Field label={t("التفاصيل", "Details")} required wide invalid={tried && !f.description.trim()}><textarea rows={4} maxLength={2000} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
