"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, Phone, Plus, Search, Building2 } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtMoney, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Avatar, Chips, Empty, ErrorState, Loading, PageHeader, Panel, Seg, Status } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons, ImportButton } from "@/components/data/ImportExport";

type Filter = "all" | "ACTIVE" | "SUSPENDED" | "overdue" | "nounit";

export default function OwnersPage() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useControl("owners");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<"cards" | "table">("cards");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const rows = q.data?.rows ?? [];
  const test = (r: Row, f: Filter) => f === "all" || (f === "overdue" ? r.overdueAmount > 0 : f === "nounit" ? !r.unitNumbers : r.accountStatus === f);
  const visible = useMemo(() => rows.filter(r => test(r, filter) && matches(r, search, ["fullName", "code", "email", "phone", "unitNumbers", "nationality", "nationalId"])), [rows, filter, search]);
  const open = (r: Row) => router.push(`/owners/${r.id}`);
  const chips: { key: Filter; label: string }[] = [
    { key: "all", label: t("الكل", "All") }, { key: "ACTIVE", label: t("حسابات نشطة", "Active accounts") }, { key: "SUSPENDED", label: t("موقوفة", "Suspended") },
    { key: "overdue", label: t("عليهم مبالغ متأخرة", "With overdue payments") }, { key: "nounit", label: t("بدون وحدة", "Without a unit") },
  ];
  return (
    <>
      <PageHeader title={t("الملاك", "Owners")} description={t("ملفات الملاك ووحداتهم وحساباتهم. اختر مالكًا لفتح ملفه الكامل.", "Owner files, their units and accounts. Choose an owner to open the full profile.")}
        actions={<>
          <ImportButton kind="owners" />
          <ExportButtons title={t("سجل الملاك", "Owners register")} file="cyrene-owners" rows={visible} columns={[
            { header: t("الرقم المرجعي", "Reference"), value: r => r.code }, { header: t("الاسم", "Name"), value: r => r.fullName }, { header: t("الهاتف", "Phone"), value: r => r.phone },
            { header: t("البريد", "Email"), value: r => r.email }, { header: t("الجنسية", "Nationality"), value: r => r.nationality }, { header: t("الوحدات", "Units"), value: r => r.unitNumbers },
            { header: t("متأخرات", "Overdue"), value: r => r.overdueAmount }, { header: t("الحساب", "Account"), value: r => codeLabel(r.accountStatus, ar) }]} />
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة مالك", "Add owner")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الاسم أو الرقم المرجعي أو الوحدة أو الهاتف", "Name, reference, unit or phone")} aria-label={t("بحث في الملاك", "Search owners")} /></div>
        <Chips items={chips.map(c => ({ ...c, count: rows.filter(r => test(r, c.key)).length }))} value={filter} onChange={setFilter} />
        <div className="ms-auto"><Seg label={t("طريقة العرض", "View")} value={view} onChange={setView} options={[{ key: "cards", label: t("بطاقات", "Cards"), icon: <LayoutGrid aria-hidden /> }, { key: "table", label: t("جدول", "Table"), icon: <List aria-hidden /> }]} /></div>
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !visible.length ? <div className="panel"><Empty title={rows.length ? t("لا يوجد ملاك مطابقون", "No owners match") : t("لا يوجد ملاك مسجلون بعد", "No owners registered yet")} action={!rows.length ? <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة أول مالك", "Add the first owner")}</button> : undefined}>{rows.length ? t("جرّب بحثًا أو فلترًا مختلفًا.", "Change the search or filter.") : t("أضف المالك يدويًا أو استورد ملف Excel.", "Add an owner by hand or import an Excel file.")}</Empty></div>
        : view === "cards" ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {visible.map(r => (
              <Link key={r.id} href={`/owners/${r.id}`} className="panel p-4 flex flex-col gap-3 hover:border-gold/60 transition-colors">
                <div className="flex items-center gap-3">
                  <Avatar name={r.fullName} url={r.profilePhotoUrl} size={48} />
                  <div className="min-w-0 flex-1"><div className="font-semibold truncate">{r.fullName}</div><div className="text-[12.5px] subtle">{r.code ?? t("بدون رقم مرجعي", "No reference number")}</div></div>
                  <Status code={r.accountStatus} />
                </div>
                <div className="flex flex-col gap-1.5 text-[13px]">
                  <span className="flex items-center gap-2 subtle"><Building2 size={14} aria-hidden /><span className="truncate text-ink">{r.unitNumbers || t("لا توجد وحدة مسجلة", "No unit registered")}</span></span>
                  <span className="flex items-center gap-2 subtle"><Phone size={14} aria-hidden /><span dir="ltr" className="text-ink">{r.phone ?? "—"}</span></span>
                </div>
                {r.overdueAmount > 0 && <div className="text-[12.5px] text-bad font-medium">{t("متأخرات: ", "Overdue: ")}{fmtMoney(r.overdueAmount, ar)}</div>}
              </Link>
            ))}
          </div>
        ) : (
          <Panel flush>
            <DataTable rows={visible} onRowClick={open} initialSort={{ key: "fullName", dir: 1 }} columns={[
              { key: "fullName", header: t("المالك", "Owner"), render: r => <span className="flex items-center gap-3"><Avatar name={r.fullName} url={r.profilePhotoUrl} size={34} /><span><span className="cell-main">{r.fullName}</span><span className="cell-sub">{r.email}</span></span></span> },
              { key: "code", header: t("الرقم المرجعي", "Reference") },
              { key: "unitNumbers", header: t("الوحدات", "Units"), render: r => r.unitNumbers || <span className="subtle">—</span> },
              { key: "phone", header: t("الهاتف", "Phone"), render: r => <span dir="ltr">{r.phone ?? "—"}</span> },
              { key: "nationality", header: t("الجنسية", "Nationality"), render: r => r.nationality ?? <span className="subtle">—</span> },
              { key: "overdueAmount", header: t("متأخرات", "Overdue"), num: true, render: r => r.overdueAmount ? <span className="text-bad">{fmtMoney(r.overdueAmount, ar)}</span> : <span className="subtle">—</span> },
              { key: "accountStatus", header: t("الحساب", "Account"), render: r => <Status code={r.accountStatus} /> },
            ]} />
          </Panel>
        )}
      {(adding || newFlag) && <RecordDrawer kind="owners" title={t("إضافة مالك", "Add owner")} onClose={() => { setAdding(false); setNewFlag(null); }} onSaved={id => router.push(`/owners/${id}`)} />}
    </>
  );
}
