"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDate, fmtMoney, mediaSrc, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Alert, Badge, Chips, ErrorState, Loading, PageHeader, Panel, Status } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons, ImportButton } from "@/components/data/ImportExport";

export default function PaymentsPage() {
  const { t, ar } = useT();
  const q = useControl("payments");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  useEffect(() => { if (newFlag) { setEdit("new"); setNewFlag(null); } }, [newFlag, setNewFlag]);
  const rows = q.data?.rows ?? [];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const pastDue = (r: Row) => r.status === "PENDING" && String(r.dueDate).slice(0, 10) < today;
  const test = (r: Row, s: string) => s === "all" || (s === "pastDue" ? pastDue(r) : r.status === s);
  const visible = rows.filter(r => test(r, status) && matches(r, search, ["ownerName", "reference", "description"]));
  const sum = (xs: Row[]) => xs.reduce((a, r) => a + Number(r.amount || 0), 0);
  const unmarked = rows.filter(pastDue);
  return (
    <>
      <PageHeader title={t("المدفوعات", "Payments")} description={t("الأقساط والمستحقات المسجلة على الملاك. حالة «متأخر» تُسجَّل يدويًا بعد مراجعة الحساب.", "Instalments and dues recorded against owners. “Overdue” is set by hand after reviewing the account.")}
        actions={<>
          <ImportButton kind="payments" />
          <ExportButtons title={t("سجل المدفوعات", "Payments ledger")} file="cyrene-payments" rows={visible}
            summary={[[t("المدفوع", "Paid"), fmtMoney(sum(visible.filter(r => r.status === "PAID")), ar)], [t("المستحق", "Due"), fmtMoney(sum(visible.filter(r => r.status === "PENDING")), ar)], [t("المتأخر", "Overdue"), fmtMoney(sum(visible.filter(r => r.status === "OVERDUE")), ar)]]}
            columns={[{ header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("المبلغ", "Amount"), value: r => r.amount }, { header: t("الاستحقاق", "Due date"), value: r => fmtDate(r.dueDate, ar) }, { header: t("السداد", "Paid on"), value: r => fmtDate(r.paidAt, ar) }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }, { header: t("المرجع", "Reference"), value: r => r.reference }, { header: t("البيان", "Description"), value: r => r.description }]} />
          <button className="btn btn-primary" onClick={() => setEdit("new")}><Plus aria-hidden />{t("تسجيل دفعة", "Record payment")}</button>
        </>} />
      <div className="ledger mb-5" style={{ "--cols": 4 } as React.CSSProperties}>
        <button className="text-start" onClick={() => setStatus("PAID")}><span className="caption">{t("إجمالي المدفوع", "Total paid")}</span><span className="figure">{fmtMoney(sum(rows.filter(r => r.status === "PAID")), ar)}</span></button>
        <button className="text-start" onClick={() => setStatus("PENDING")}><span className="caption">{t("مستحق", "Due")}</span><span className="figure">{fmtMoney(sum(rows.filter(r => r.status === "PENDING")), ar)}</span></button>
        <button className="text-start" onClick={() => setStatus("OVERDUE")}><span className="caption">{t("متأخر السداد", "Overdue")}</span><span className="figure text-bad">{fmtMoney(sum(rows.filter(r => r.status === "OVERDUE")), ar)}</span></button>
        <button className="text-start" onClick={() => setStatus("pastDue")}><span className="caption">{t("تجاوز الاستحقاق ولم يُحدَّث", "Past due, not yet updated")}</span><span className="figure">{fmtMoney(sum(unmarked), ar)}</span><span className="note">{t(`${unmarked.length} دفعة`, `${unmarked.length} payments`)}</span></button>
      </div>
      {unmarked.length > 0 && <div className="mb-4"><Alert tone="warn">{t(`${unmarked.length} دفعة تجاوزت تاريخ الاستحقاق وما زالت «مستحقة». راجعها وحدّث حالتها.`, `${unmarked.length} payments are past their due date but still marked “Due”. Review them and update their status.`)}</Alert></div>}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("المالك أو المرجع", "Owner or reference")} aria-label={t("بحث في المدفوعات", "Search payments")} /></div>
        <Chips value={status} onChange={setStatus} items={[["all", t("الكل", "All")], ["PENDING", codeLabel("PENDING", ar)], ["pastDue", t("تجاوزت الاستحقاق", "Past due")], ["OVERDUE", codeLabel("OVERDUE", ar)], ["PAID", codeLabel("PAID", ar)]].map(([key, label]) => ({ key, label, count: rows.filter(r => test(r, key)).length }))} />
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} onRowClick={setEdit} initialSort={{ key: "dueDate", dir: -1 }} empty={{ title: t("لا توجد مدفوعات مطابقة", "No payments match") }} columns={[
            { key: "ownerName", header: t("المالك", "Owner"), render: r => <Link className="cell-main hover:text-gold-ink" href={`/owners/${r.ownerId}`} onClick={e => e.stopPropagation()}>{r.ownerName}</Link> },
            { key: "amount", header: t("المبلغ", "Amount"), num: true, value: r => Number(r.amount), render: r => <b className="num">{fmtMoney(r.amount, ar)}</b> },
            { key: "description", header: t("البيان", "Description"), render: r => r.description ?? <span className="subtle">—</span> },
            { key: "dueDate", header: t("الاستحقاق", "Due"), render: r => fmtDate(r.dueDate, ar) }, { key: "paidAt", header: t("السداد", "Paid on"), render: r => fmtDate(r.paidAt, ar) },
            { key: "reference", header: t("المرجع", "Reference"), render: r => r.receiptUrl ? <a className="hover:text-gold-ink underline" href={mediaSrc(r.receiptUrl)!} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}>{r.reference ?? t("الإيصال", "Receipt")}</a> : r.reference ?? "—" },
            { key: "status", header: t("الحالة", "Status"), render: r => <span className="flex items-center gap-1.5"><Status code={r.status} />{pastDue(r) && <Badge tone="warn" plain>{t("تجاوز الاستحقاق", "Past due")}</Badge>}</span> },
          ]} />
        )}
      </Panel>
      {edit && <RecordDrawer kind="payments" row={edit === "new" ? undefined : edit} defaults={{ status: "PENDING" }} title={edit === "new" ? t("تسجيل دفعة", "Record payment") : t("تعديل الدفعة", "Edit payment")} onClose={() => setEdit(null)} />}
    </>
  );
}
