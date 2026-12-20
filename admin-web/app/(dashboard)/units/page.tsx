"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, LayoutGrid, List, Plus, Search } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtNumber, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Panel, Seg, Status } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { UnitDirectory, groupUnits } from "@/components/data/Units";
import { ExportButtons, ImportButton } from "@/components/data/ImportExport";

type Filter = "all" | "OWNED" | "VACANT";

export default function UnitsPage() {
  const { t, ar } = useT();
  const router = useRouter();
  const q = useControl("units");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<"directory" | "table">("directory");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [type, setType] = useState("all");
  const rows = q.data?.rows ?? [];
  const types = [...new Set(rows.map(r => r.type).filter(Boolean))];
  const visible = useMemo(() => rows.filter(r => (filter === "all" || r.occupancy === filter) && (type === "all" || r.type === type) && matches(r, search, ["number", "code", "block", "building", "zone", "ownerName", "floor"])), [rows, filter, type, search]);
  const groups = groupUnits(visible, t("غير محدد", "Not set"));
  return (
    <>
      <PageHeader title={t("الوحدات", "Units")} description={t("كل وحدات الكمبوند حسب البلوك والمبنى، مع المالك الحالي وسجل الملكية.", "Every unit in the compound by block and building, with its current owner and ownership history.")}
        actions={<>
          <ImportButton kind="units" />
          <ExportButtons title={t("سجل الوحدات", "Units register")} file="cyrene-units" rows={visible}
            summary={[[t("الوحدات", "Units"), String(visible.length)], [t("مملوكة", "Owned"), String(visible.filter(r => r.ownerId).length)], [t("بدون مالك", "Without owner"), String(visible.filter(r => !r.ownerId).length)]]}
            columns={[
              { header: t("كود الوحدة", "Unit code"), value: r => r.code }, { header: t("رقم الوحدة", "Unit"), value: r => r.number }, { header: t("النوع", "Type"), value: r => codeLabel(r.type, ar) },
              { header: t("المنطقة", "Zone"), value: r => r.zone }, { header: t("البلوك", "Block"), value: r => r.block }, { header: t("المبنى", "Building"), value: r => r.building }, { header: t("الدور", "Floor"), value: r => r.floor },
              { header: t("المساحة م²", "Area m²"), value: r => r.area }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("الحالة", "Status"), value: r => codeLabel(r.occupancy, ar) }]} />
          <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة وحدة", "Add unit")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("رقم الوحدة أو المبنى أو المالك", "Unit, building or owner")} aria-label={t("بحث في الوحدات", "Search units")} /></div>
        <Chips value={filter} onChange={setFilter} items={([["all", t("الكل", "All")], ["OWNED", t("مملوكة", "Owned")], ["VACANT", t("بدون مالك", "Without owner")]] as [Filter, string][]).map(([key, label]) => ({ key, label, count: rows.filter(r => key === "all" || r.occupancy === key).length }))} />
        {types.length > 1 && <select className="select w-auto" value={type} onChange={e => setType(e.target.value)} aria-label={t("نوع الوحدة", "Unit type")}>
          <option value="all">{t("كل الأنواع", "All types")}</option>{types.map(x => <option key={x} value={x}>{codeLabel(x, ar)}</option>)}
        </select>}
        <div className="ms-auto"><Seg label={t("طريقة العرض", "View")} value={view} onChange={setView} options={[{ key: "directory", label: t("دليل المباني", "Directory"), icon: <LayoutGrid aria-hidden /> }, { key: "table", label: t("جدول", "Table"), icon: <List aria-hidden /> }]} /></div>
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !visible.length ? <div className="panel"><Empty icon={Building2} title={rows.length ? t("لا توجد وحدات مطابقة", "No units match") : t("لا توجد وحدات مسجلة بعد", "No units registered yet")} action={!rows.length ? <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة وحدة", "Add unit")}</button> : undefined}>{rows.length ? t("غيّر البحث أو الفلتر.", "Change the search or filter.") : t("يمكن إضافة الوحدات يدويًا أو استيرادها من ملف Excel.", "Units can be added by hand or imported from Excel.")}</Empty></div>
        : view === "directory" ? <UnitDirectory groups={groups} /> : (
          <Panel flush>
            <DataTable rows={visible} onRowClick={r => router.push(`/units/${r.id}`)} columns={[
              { key: "number", header: t("الوحدة", "Unit"), render: r => <span><span className="cell-main">{r.number}</span>{r.code && <span className="cell-sub">{r.code}</span>}</span> },
              { key: "type", header: t("النوع", "Type"), render: r => codeLabel(r.type, ar) }, { key: "zone", header: t("المنطقة", "Zone"), render: r => r.zone ?? "—" },
              { key: "block", header: t("البلوك", "Block"), render: r => r.block ?? "—" }, { key: "building", header: t("المبنى", "Building"), render: r => r.building ?? "—" }, { key: "floor", header: t("الدور", "Floor"), render: r => r.floor ?? "—" },
              { key: "area", header: t("المساحة م²", "Area m²"), num: true, render: r => r.area ? fmtNumber(r.area, ar) : "—" },
              { key: "ownerName", header: t("المالك", "Owner"), render: r => r.ownerId ? <Link className="hover:text-gold-ink" href={`/owners/${r.ownerId}`} onClick={e => e.stopPropagation()}>{r.ownerName}</Link> : <span className="subtle">—</span> },
              { key: "occupancy", header: t("الحالة", "Status"), render: r => <Status code={r.occupancy} /> },
            ]} />
          </Panel>
        )}
      {(adding || newFlag) && <RecordDrawer kind="units" title={t("إضافة وحدة", "Add unit")} onClose={() => { setAdding(false); setNewFlag(null); }} onSaved={id => router.push(`/units/${id}`)} />}
    </>
  );
}
