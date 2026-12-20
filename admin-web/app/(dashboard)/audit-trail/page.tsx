"use client";
import { useMemo, useState } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { useControl } from "@/hooks/useControl";
import { actionLabel, entityLabel } from "@/lib/audit";
import { codeLabel, fmtDateTime, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Chips, ErrorState, Field, Loading, PageHeader, Panel, Status } from "@/components/ui/kit";
import { ExportButtons } from "@/components/data/ImportExport";

const day = (d: string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });

export default function AuditTrailPage() {
  const { t, ar } = useT();
  const q = useControl("audit");
  const [search, setSearch] = useState("");
  const [outcome, setOutcome] = useState("all");
  const [entity, setEntity] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = q.data?.rows ?? [];
  const entities = useMemo(() => [...new Set(rows.map(r => r.entityType).filter(Boolean))].sort(), [rows]);
  const visible = rows.filter(r => (outcome === "all" || (outcome === "SUCCESS" ? r.outcome === "SUCCESS" : r.outcome !== "SUCCESS")) && (entity === "all" || r.entityType === entity) && (!from || day(r.occurredAt) >= from) && (!to || day(r.occurredAt) <= to)
    && matches({ ...r, label: actionLabel(r.action, ar) }, search, ["actorEmail", "action", "label", "entityId"]));
  return (
    <>
      <PageHeader title={t("سجل العمليات", "Audit trail")} description={t("كل عملية حساسة في النظام: من نفذها ومتى ونتيجتها. السجل للقراءة فقط ولا يمكن تعديله أو استيراده.", "Every sensitive action in the system: who did it, when, and the outcome. The log is read-only and can't be edited or imported.")}
        actions={<ExportButtons title={t("سجل العمليات", "Audit trail")} file="cyrene-audit-trail" rows={visible} columns={[{ header: t("الوقت", "Time"), value: r => fmtDateTime(r.occurredAt, ar) }, { header: t("المستخدم", "User"), value: r => r.actorEmail }, { header: t("العملية", "Action"), value: r => actionLabel(r.action, ar) }, { header: t("الكود", "Code"), value: r => r.action }, { header: t("السجل", "Record"), value: r => entityLabel(r.entityType, ar) }, { header: t("المعرف", "ID"), value: r => r.entityId }, { header: t("النتيجة", "Outcome"), value: r => codeLabel(r.outcome, ar) }]} />} />
      {q.data?.rows.length === 1000 && <p className="subtle text-[12.5px] mb-3">{t("يعرض آخر 1000 عملية. للفترات الأقدم استخدم صفحة التقارير.", "Showing the latest 1,000 actions. Use Reports for older periods.")}</p>}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("المستخدم أو العملية أو المعرف", "User, action or ID")} aria-label={t("بحث في السجل", "Search the log")} /></div>
        <Chips value={outcome} onChange={setOutcome} items={[{ key: "all", label: t("الكل", "All") }, { key: "SUCCESS", label: t("ناجحة", "Succeeded") }, { key: "FAILURE", label: t("لم تكتمل", "Unsuccessful"), count: rows.filter(r => r.outcome !== "SUCCESS").length }]} />
        <select className="select w-auto" value={entity} onChange={e => setEntity(e.target.value)} aria-label={t("نوع السجل", "Record type")}><option value="all">{t("كل السجلات", "All record types")}</option>{entities.map(e => <option key={e} value={e}>{entityLabel(e, ar)}</option>)}</select>
        <Field label={t("من", "From")}><input type="date" value={from} onChange={e => setFrom(e.target.value)} /></Field>
        <Field label={t("إلى", "To")}><input type="date" value={to} onChange={e => setTo(e.target.value)} /></Field>
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} initialSort={{ key: "occurredAt", dir: -1 }} pageSize={50} empty={{ title: t("لا توجد عمليات مطابقة", "No matching actions") }} columns={[
            { key: "occurredAt", header: t("الوقت", "Time"), render: r => <span className="num whitespace-nowrap">{fmtDateTime(r.occurredAt, ar)}</span> },
            { key: "actorEmail", header: t("المستخدم", "User"), render: r => r.actorEmail ? <span dir="ltr" className="text-[13px]">{r.actorEmail}</span> : <span className="subtle">{t("النظام", "System")}</span> },
            { key: "action", header: t("العملية", "Action"), value: r => actionLabel(r.action, ar), render: r => <span><span className="cell-main">{actionLabel(r.action, ar)}</span><span className="cell-sub" dir="ltr">{r.action}</span></span> },
            { key: "entityType", header: t("السجل", "Record"), value: r => entityLabel(r.entityType, ar), render: r => <span><span>{entityLabel(r.entityType, ar)}</span>{r.entityId && <span className="cell-sub num" dir="ltr">{String(r.entityId).slice(0, 12)}…</span>}</span> },
            { key: "outcome", header: t("النتيجة", "Outcome"), render: r => <Status code={r.outcome} /> },
          ]} />
        )}
      </Panel>
      <p className="subtle text-[12.5px] mt-3 flex items-center gap-1.5"><ShieldCheck size={14} aria-hidden />{t("لا يُسجَّل في هذا السجل أي كلمة مرور أو رمز دخول.", "No passwords or access tokens are ever written to this log.")}</p>
    </>
  );
}
