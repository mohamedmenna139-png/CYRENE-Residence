"use client";
import { useState } from "react";
import { ConciergeBell, Pencil, Plus, Search } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtMoney, fmtNumber, mediaSrc, useT } from "@/lib/ui";
import { matches } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Stars, Status } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons, ImportButton } from "@/components/data/ImportExport";

export default function CatalogPage() {
  const { t, ar } = useT();
  const q = useControl("catalog");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [edit, setEdit] = useState<Row | null | "new">(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const rows = q.data?.rows ?? [];
  const categories = [...new Set(rows.map(r => r.category).filter(Boolean))].sort();
  const visible = rows.filter(r => (category === "all" || r.category === category) && matches(r, search, ["name", "nameEn", "category", "description"]));
  const maxRequests = Math.max(1, ...rows.map(r => r.requests ?? 0));
  return (
    <>
      <PageHeader title={t("دليل الخدمات", "Service catalog")} description={t("الخدمات التي يطلبها الملاك من التطبيق، برسومها ومدة تنفيذها المستهدفة وأدائها الفعلي.", "Services owners can request from the app, with fees, target times and how they actually perform.")}
        actions={<>
          <ImportButton kind="catalog" />
          <ExportButtons title={t("دليل الخدمات", "Service catalog")} file="cyrene-service-catalog" rows={visible} columns={[
            { header: t("الخدمة", "Service"), value: r => r.name }, { header: t("الاسم بالإنجليزية", "English name"), value: r => r.nameEn }, { header: t("التصنيف", "Category"), value: r => r.category },
            { header: t("الرسوم", "Fee"), value: r => r.price }, { header: t("المدة المستهدفة (ساعة)", "Target hours"), value: r => r.slaHours }, { header: t("الطلبات", "Requests"), value: r => r.requests },
            { header: t("المكتمل", "Completed"), value: r => r.completed }, { header: t("متوسط التقييم", "Average rating"), value: r => r.rating }, { header: t("الإتاحة", "Availability"), value: r => codeLabel(r.availability, ar) }]} />
          <button className="btn btn-primary" onClick={() => setEdit("new")}><Plus aria-hidden />{t("إضافة خدمة", "Add service")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("اسم الخدمة أو التصنيف", "Service name or category")} aria-label={t("بحث في الخدمات", "Search services")} /></div>
        {categories.length > 1 && <Chips value={category} onChange={setCategory} items={[{ key: "all", label: t("كل التصنيفات", "All categories"), count: rows.length }, ...categories.map(c => ({ key: c, label: c, count: rows.filter(r => r.category === c).length }))]} />}
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !visible.length ? <div className="panel"><Empty icon={ConciergeBell} title={rows.length ? t("لا توجد خدمات مطابقة", "No services match") : t("لا توجد خدمات في الدليل", "The catalog is empty")} action={!rows.length ? <button className="btn btn-primary" onClick={() => setEdit("new")}>{t("إضافة أول خدمة", "Add the first service")}</button> : undefined} /></div>
        : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(r => (
              <article key={r.id} className={`panel overflow-hidden flex flex-col ${r.availability === "INACTIVE" ? "opacity-75" : ""}`}>
                {mediaSrc(r.photoUrl) ? <img src={mediaSrc(r.photoUrl)!} alt="" className="w-full h-36 object-cover" /> : <div className="h-14 bg-surface-2 border-b border-line flex items-center px-4 gap-2 subtle text-[12.5px]"><ConciergeBell size={16} aria-hidden />{r.category}</div>}
                <div className="p-4 flex flex-col gap-3 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0"><h3 className="font-semibold text-[15.5px]">{r.name}</h3><p className="subtle text-[12.5px]">{r.nameEn ? `${r.nameEn} · ` : ""}{r.category}</p></div>
                    <Status code={r.availability} />
                  </div>
                  <p className="text-[13.5px] line-clamp-3 text-muted">{r.description}</p>
                  <dl className="grid grid-cols-3 gap-2 text-[12.5px] mt-auto">
                    <div><dt className="subtle">{t("الرسوم", "Fee")}</dt><dd className="font-semibold">{r.price != null ? (Number(r.price) === 0 ? t("مجانية", "Free") : fmtMoney(r.price, ar)) : "—"}</dd></div>
                    <div><dt className="subtle">{t("المدة المستهدفة", "Target time")}</dt><dd className="font-semibold">{r.slaHours != null ? t(`${fmtNumber(r.slaHours, ar)} س`, `${fmtNumber(r.slaHours, ar)} h`) : "—"}</dd></div>
                    <div><dt className="subtle">{t("الفعلي", "Actual avg.")}</dt><dd className="font-semibold">{r.averageHours != null ? t(`${fmtNumber(r.averageHours, ar, 1)} س`, `${fmtNumber(r.averageHours, ar, 1)} h`) : "—"}</dd></div>
                  </dl>
                  <div>
                    <div className="flex justify-between text-[12.5px] mb-1"><span>{t(`${r.requests} طلب · ${r.completed} مكتمل`, `${r.requests} requests · ${r.completed} completed`)}</span><Stars value={r.rating} /></div>
                    <div className="bar-track" aria-hidden><i style={{ width: `${(100 * (r.requests ?? 0)) / maxRequests}%` }} /></div>
                  </div>
                  <button className="btn btn-sm self-start" onClick={() => setEdit(r)}><Pencil aria-hidden />{t("تعديل", "Edit")}</button>
                </div>
              </article>
            ))}
          </div>
        )}
      {(edit || newFlag) && <RecordDrawer kind="catalog" row={edit && edit !== "new" ? edit : undefined} title={edit && edit !== "new" ? t("تعديل الخدمة", "Edit service") : t("إضافة خدمة", "Add service")} onClose={() => { setEdit(null); setNewFlag(null); }} />}
    </>
  );
}
