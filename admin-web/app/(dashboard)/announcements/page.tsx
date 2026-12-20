"use client";
import { useEffect, useState } from "react";
import { Megaphone, Paperclip, Pencil, Plus, Search } from "lucide-react";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDateTime, mediaSrc, useT } from "@/lib/ui";
import { matches } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Status } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

const TYPES = ["ANNOUNCEMENT", "ALERT", "URGENT", "EVENT", "NEWS"];

export default function AnnouncementsPage() {
  const { t, ar } = useT();
  const q = useControl("announcements");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [type, setType] = useState("all");
  const [search, setSearch] = useState("");
  useEffect(() => { if (newFlag) { setEdit("new"); setNewFlag(null); } }, [newFlag, setNewFlag]);
  const rows = q.data?.rows ?? [];
  const visible = rows.filter(r => (type === "all" || r.type === type) && matches(r, search, ["title", "body"]));
  return (
    <>
      <PageHeader title={t("الإعلانات والتنبيهات", "Announcements and alerts")} description={t("ما يُنشر هنا يظهر للملاك في تطبيقهم فور الحفظ.", "Anything published here appears in the owner app as soon as it's saved.")}
        actions={<>
          <ExportButtons title={t("الإعلانات", "Announcements")} file="cyrene-announcements" rows={visible} columns={[{ header: t("العنوان", "Title"), value: r => r.title }, { header: t("النوع", "Type"), value: r => codeLabel(r.type, ar) }, { header: t("المحتوى", "Content"), value: r => r.body }, { header: t("تاريخ النشر", "Published"), value: r => fmtDateTime(r.publishedAt, ar) }]} />
          <button className="btn btn-primary" onClick={() => setEdit("new")}><Plus aria-hidden />{t("نشر إعلان", "Publish announcement")}</button>
        </>} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("العنوان أو المحتوى", "Title or content")} aria-label={t("بحث في الإعلانات", "Search announcements")} /></div>
        <Chips value={type} onChange={setType} items={[{ key: "all", label: t("الكل", "All"), count: rows.length }, ...TYPES.filter(x => rows.some(r => r.type === x)).map(x => ({ key: x, label: codeLabel(x, ar), count: rows.filter(r => r.type === x).length }))]} />
      </div>
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>
        : !visible.length ? <div className="panel"><Empty icon={Megaphone} title={rows.length ? t("لا توجد إعلانات مطابقة", "No announcements match") : t("لم يُنشر أي إعلان بعد", "Nothing has been published yet")} action={!rows.length ? <button className="btn btn-primary" onClick={() => setEdit("new")}>{t("نشر أول إعلان", "Publish the first announcement")}</button> : undefined} /></div>
        : (
          <ol className="flex flex-col gap-3 max-w-[860px]">
            {visible.map(r => (
              <li key={r.id} className={`panel p-5 border-s-4 ${r.type === "URGENT" || r.type === "ALERT" ? "border-s-bad" : r.type === "EVENT" ? "border-s-gold" : "border-s-info"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><div className="flex items-center gap-2 mb-1"><Status code={r.type} /><span className="subtle text-[12.5px]">{fmtDateTime(r.publishedAt, ar)}</span></div><h3 className="text-[17px] font-semibold">{r.title}</h3></div>
                  <button className="btn btn-sm" onClick={() => setEdit(r)}><Pencil aria-hidden />{t("تعديل", "Edit")}</button>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-[14px] leading-7">{r.body}</p>
                {mediaSrc(r.attachmentUrl) && <a className="inline-flex items-center gap-1.5 mt-3 text-[13px] font-medium text-gold-ink hover:underline" href={mediaSrc(r.attachmentUrl)!} target="_blank" rel="noreferrer"><Paperclip size={14} aria-hidden />{t("المرفق", "Attachment")}</a>}
              </li>
            ))}
          </ol>
        )}
      {edit && <RecordDrawer kind="announcements" row={edit === "new" ? undefined : edit} title={edit === "new" ? t("نشر إعلان", "Publish announcement") : t("تعديل الإعلان", "Edit announcement")} onClose={() => setEdit(null)} />}
    </>
  );
}
