"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Check, Clock, MapPin, Pencil, Plus, Users, X } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDateTime, fmtMoney, fmtNumber, mediaSrc, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Panel, Status, Tabs, useAction, useFeedback } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

type Tab = "bookings" | "facilities";

export default function FacilitiesPage() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("bookings");
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [facility, setFacility] = useState<Row | "new" | null>(null);
  const [booking, setBooking] = useState<Row | null | "new">(null);
  const bookings = useControl("bookings", { refetch: 30_000 });
  const facilities = useControl("facilities");
  useEffect(() => { if (newFlag) { setTab("facilities"); setFacility("new"); setNewFlag(null); } }, [newFlag, setNewFlag]);
  const pending = (bookings.data?.rows ?? []).filter(b => b.status === "PENDING").length;
  return (
    <>
      <PageHeader title={t("المرافق والحجوزات", "Facilities and reservations")} description={t("مرافق الكمبوند وحجوزات الملاك. يمنع النظام تداخل حجزين مؤكدين أو معلّقين على المرفق نفسه.", "Compound facilities and owner reservations. The system refuses two pending or confirmed reservations that overlap on the same facility.")}
        actions={<>
          <button className="btn" onClick={() => setFacility("new")}><Plus aria-hidden />{t("إضافة مرفق", "Add facility")}</button>
          <button className="btn btn-primary" onClick={() => setBooking("new")}><CalendarPlus aria-hidden />{t("حجز نيابة عن مالك", "Book for an owner")}</button>
        </>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "bookings", label: t("الحجوزات", "Reservations"), count: pending || undefined }, { key: "facilities", label: t("المرافق", "Facilities"), count: facilities.data?.rows.length }]} />
      <div className="mt-5">
        {tab === "bookings" ? <Bookings q={bookings} /> : <Facilities q={facilities} edit={setFacility} />}
      </div>
      {facility && <RecordDrawer kind="facilities" row={facility === "new" ? undefined : facility} title={facility === "new" ? t("إضافة مرفق", "Add facility") : t("تعديل المرفق", "Edit facility")} onClose={() => setFacility(null)} />}
      {booking && <RecordDrawer kind="bookings" defaults={{ status: "CONFIRMED" }} title={t("حجز مرفق نيابة عن مالك", "Reserve a facility for an owner")} onClose={() => setBooking(null)} />}
    </>
  );
}

function Bookings({ q }: { q: ReturnType<typeof useControl> }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const [filter, setFilter] = useState("PENDING");
  const [facility, setFacility] = useState("all");
  const rows = q.data?.rows ?? [];
  const now = Date.now();
  const test = (r: Row, f: string) => f === "all" || (f === "upcoming" ? r.status === "CONFIRMED" && +new Date(r.endsAt) >= now : r.status === f);
  const names = [...new Set(rows.map(r => r.facilityName))];
  const visible = rows.filter(r => test(r, filter) && (facility === "all" || r.facilityName === facility));
  const decide = async (r: Row, status: "CONFIRMED" | "REJECTED" | "CANCELLED") => {
    if (status !== "CONFIRMED" && !await confirm({ title: status === "REJECTED" ? t("رفض الحجز؟", "Reject this reservation?") : t("إلغاء الحجز؟", "Cancel this reservation?"), body: `${r.facilityName} — ${r.ownerName}`, confirm: status === "REJECTED" ? t("رفض", "Reject") : t("إلغاء الحجز", "Cancel reservation"), danger: true })) return;
    if (await run(() => api.patch(`/management/bookings/${r.id}`, { status }), status === "CONFIRMED" ? t("تم تأكيد الحجز", "Reservation confirmed") : status === "REJECTED" ? t("تم رفض الحجز", "Reservation rejected") : t("تم إلغاء الحجز", "Reservation cancelled"))) await qc.invalidateQueries();
  };
  return (
    <Panel flush actions={<div className="flex flex-wrap items-center gap-2">
      {names.length > 1 && <select className="select w-auto" value={facility} onChange={e => setFacility(e.target.value)} aria-label={t("المرفق", "Facility")}><option value="all">{t("كل المرافق", "All facilities")}</option>{names.map(n => <option key={n} value={n}>{n}</option>)}</select>}
      <ExportButtons title={t("حجوزات المرافق", "Facility reservations")} file="cyrene-reservations" rows={visible} columns={[{ header: t("المرفق", "Facility"), value: r => r.facilityName }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("من", "From"), value: r => fmtDateTime(r.startsAt, ar) }, { header: t("إلى", "To"), value: r => fmtDateTime(r.endsAt, ar) }, { header: t("الأشخاص", "Guests"), value: r => r.guests }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) }]} />
    </div>} head={<Chips value={filter} onChange={setFilter} items={[["PENDING", t("بانتظار الموافقة", "Awaiting approval")], ["upcoming", t("مؤكدة قادمة", "Upcoming confirmed")], ["CONFIRMED", t("كل المؤكدة", "All confirmed")], ["REJECTED", codeLabel("REJECTED", ar)], ["CANCELLED", codeLabel("CANCELLED", ar)], ["all", t("الكل", "All")]].map(([key, label]) => ({ key, label, count: rows.filter(r => test(r, key)).length }))} />}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={visible} initialSort={{ key: "startsAt", dir: filter === "PENDING" || filter === "upcoming" ? 1 : -1 }} empty={{ title: filter === "PENDING" ? t("لا توجد حجوزات بانتظار الموافقة", "No reservations awaiting approval") : t("لا توجد حجوزات", "No reservations") }} columns={[
          { key: "facilityName", header: t("المرفق", "Facility"), render: r => <span className="cell-main">{r.facilityName}</span> },
          { key: "ownerName", header: t("المالك", "Owner"), render: r => <Link className="hover:text-gold-ink" href={`/owners/${r.ownerId}`}>{r.ownerName}</Link> },
          { key: "startsAt", header: t("من", "From"), render: r => fmtDateTime(r.startsAt, ar) }, { key: "endsAt", header: t("إلى", "To"), render: r => fmtDateTime(r.endsAt, ar) },
          { key: "guests", header: t("الأشخاص", "Guests"), num: true, render: r => r.guests ?? "—" }, { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          { key: "act", header: "", sortable: false, render: r => {
            const past = +new Date(r.endsAt) < now;
            if (r.status === "PENDING" && !past) return <span className="flex gap-1.5"><button className="btn btn-sm btn-ok" disabled={busy} onClick={() => decide(r, "CONFIRMED")}><Check aria-hidden />{t("تأكيد", "Confirm")}</button><button className="btn btn-sm" disabled={busy} onClick={() => decide(r, "REJECTED")}><X aria-hidden />{t("رفض", "Reject")}</button></span>;
            if (r.status === "CONFIRMED" && !past) return <button className="btn btn-sm" disabled={busy} onClick={() => decide(r, "CANCELLED")}>{t("إلغاء", "Cancel")}</button>;
            return null;
          } },
        ]} />
      )}
    </Panel>
  );
}

function Facilities({ q, edit }: { q: ReturnType<typeof useControl>; edit: (r: Row) => void }) {
  const { t, ar } = useT();
  const rows = q.data?.rows ?? [];
  if (q.isLoading) return <div className="panel"><Loading /></div>;
  if (q.isError) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  if (!rows.length) return <div className="panel"><Empty title={t("لا توجد مرافق مسجلة", "No facilities registered")}>{t("أضف المرافق التي يمكن للملاك حجزها، مثل حمام السباحة أو قاعة المناسبات، مع مواعيدها وسعتها.", "Add the facilities owners can reserve, such as a pool or event hall, with their hours and capacity.")}</Empty></div>;
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {rows.map(f => (
        <article key={f.id} className={`panel overflow-hidden flex flex-col ${f.availability === "INACTIVE" ? "opacity-75" : ""}`}>
          {mediaSrc(f.photoUrl) ? <img src={mediaSrc(f.photoUrl)!} alt="" className="facility-photo" /> : <div className="h-3 bg-navy" />}
          <div className="p-4 flex flex-col gap-3 flex-1">
            <div className="flex items-start justify-between gap-2"><div><h3 className="font-semibold text-[16px]">{f.name}</h3>{f.facilityType && <p className="subtle text-[12.5px]">{f.facilityType}</p>}</div><Status code={f.availability} /></div>
            <p className="text-[13.5px] text-muted line-clamp-3">{f.description}</p>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              <li className="flex items-center gap-2"><MapPin size={14} className="subtle" aria-hidden />{f.location ?? <span className="subtle">{t("الموقع غير مسجل", "Location not recorded")}</span>}</li>
              <li className="flex items-center gap-2"><Clock size={14} className="subtle" aria-hidden />{f.hours ?? <span className="subtle">{t("المواعيد غير مسجلة", "Hours not recorded")}</span>}</li>
              <li className="flex items-center gap-2"><Users size={14} className="subtle" aria-hidden />{f.capacity ? t(`السعة ${fmtNumber(f.capacity, ar)} فرد`, `Capacity ${fmtNumber(f.capacity, ar)}`) : <span className="subtle">{t("السعة غير مسجلة", "Capacity not recorded")}</span>}</li>
            </ul>
            {f.rules && <details className="text-[13px]"><summary className="cursor-pointer font-medium">{t("قواعد الاستخدام", "Rules")}</summary><p className="mt-1 whitespace-pre-wrap text-muted">{f.rules}</p></details>}
            <div className="flex items-center justify-between mt-auto pt-2 border-t border-line">
              <span className="text-[13px]">{f.price != null ? (Number(f.price) === 0 ? t("بدون رسوم", "No fee") : fmtMoney(f.price, ar)) : <span className="subtle">{t("الرسوم غير محددة", "Fee not set")}</span>} · {t(`${f.bookings} حجز`, `${f.bookings} reservations`)}</span>
              <button className="btn btn-sm" onClick={() => edit(f)}><Pencil aria-hidden />{t("تعديل", "Edit")}</button>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
