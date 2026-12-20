"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeftRight, Building2, ConciergeBell, Pencil, Printer } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useAdmin, useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDate, fmtDateTime, fmtMoney, fmtNumber, place, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Alert, Badge, DL, ErrorState, Field, Loading, Modal, Panel, Stars, Status, Tabs, useAction } from "@/components/ui/kit";
import { Documents, Section } from "@/components/data/Profile";
import { RecordDrawer } from "@/components/data/RecordDrawer";

type P = { unit: Row; owner: { id: string; fullName: string; phone: string | null; email: string } | null; ownership: Row[]; requests: Row[]; visitors: Row[]; residentCases: Row[]; activeTasks: number };
type Tab = "overview" | "ownership" | "requests" | "visitors" | "cases";

export default function UnitProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { t, ar } = useT();
  const router = useRouter();
  const q = useAdmin<P>(`units/${id}`);
  const list = useControl("units");
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [transfer, setTransfer] = useState(false);
  const [request, setRequest] = useState(false);
  if (q.isLoading) return <div className="panel"><Loading rows={8} /></div>;
  if (q.isError || !q.data) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const { unit: u, owner } = q.data;
  const row = list.data?.rows.find(r => r.id === id);
  const location = [place(t("منطقة ", "Zone "), u.zone), place(t("بلوك ", "Block "), u.block), place(t("مبنى ", "Building "), u.building), place(t("دور ", "Floor "), u.floor)].filter(Boolean).join(" · ");
  const open = q.data.requests.filter(r => !["COMPLETED", "CANCELLED"].includes(r.status)).length;
  return (
    <>
      <nav className="crumbs no-print"><Link href="/units">{t("الوحدات", "Units")}</Link><span>/</span><span>{u.number}</span></nav>
      <div className="profile-head mb-5">
        <div className="w-[76px] h-[76px] rounded-2xl grid place-items-center bg-navy text-[#F3E7CF]"><Building2 size={34} aria-hidden /></div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><h1>{t("وحدة ", "Unit ")}{u.number}</h1><Status code={owner ? "OWNED" : "VACANT"} />{u.type && <Badge plain>{codeLabel(u.type, ar)}</Badge>}</div>
          <div className="profile-meta">
            <span>{u.code ? t("كود ", "Code ") + u.code : t("بدون كود", "No unit code")}</span>
            <span>{location || t("الموقع غير مسجل", "Location not recorded")}</span>
            <span>{owner ? <>{t("المالك: ", "Owner: ")}<Link className="text-ink hover:text-gold-ink font-medium" href={`/owners/${owner.id}`}>{owner.fullName}</Link></> : t("بدون مالك حالي", "No current owner")}</span>
          </div>
        </div>
        <div className="toolbar no-print">
          <button className="btn" onClick={() => window.print()}><Printer aria-hidden />{t("طباعة", "Print")}</button>
          <button className="btn" onClick={() => setTransfer(true)}><ArrowLeftRight aria-hidden />{owner ? t("نقل الملكية", "Transfer ownership") : t("تسجيل مالك", "Assign owner")}</button>
          <button className="btn btn-primary" disabled={!row} onClick={() => setEditing(true)}><Pencil aria-hidden />{t("تعديل الوحدة", "Edit unit")}</button>
        </div>
      </div>
      <div className="ledger mb-5" style={{ "--cols": 4 } as React.CSSProperties}>
        <div><span className="caption">{t("المساحة", "Area")}</span><span className="figure">{u.area ? `${fmtNumber(u.area, ar)} ${t("م²", "m²")}` : "—"}</span></div>
        <div><span className="caption">{t("طلبات مفتوحة", "Open requests")}</span><span className="figure">{fmtNumber(open, ar)}</span></div>
        <div><span className="caption">{t("مهام جارية", "Active tasks")}</span><span className="figure">{fmtNumber(q.data.activeTasks, ar)}</span></div>
        <div><span className="caption">{t("ملاك عبر التاريخ", "Owners over time")}</span><span className="figure">{fmtNumber(q.data.ownership.length, ar)}</span></div>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { key: "overview", label: t("بيانات الوحدة", "Unit details") }, { key: "ownership", label: t("سجل الملكية والعقود", "Ownership and contracts"), count: q.data.ownership.length },
        { key: "requests", label: t("الطلبات والصيانة", "Requests and maintenance"), count: q.data.requests.length }, { key: "visitors", label: t("الزوار", "Visitors"), count: q.data.visitors.length },
        { key: "cases", label: t("بلاغات السكان", "Resident cases"), count: q.data.residentCases.length },
      ]} />
      <div className="mt-5 flex flex-col gap-5">
        {tab === "overview" && <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <Panel title={t("بيانات الوحدة", "Unit details")}>
            <DL items={[
              [t("رقم الوحدة", "Unit number"), u.number], [t("كود الوحدة", "Unit code"), u.code], [t("النوع", "Type"), u.type ? codeLabel(u.type, ar) : null],
              [t("المنطقة", "Zone"), u.zone], [t("البلوك", "Block"), u.block], [t("المبنى", "Building"), u.building], [t("الدور", "Floor"), u.floor],
              [t("المساحة", "Area"), u.area ? `${fmtNumber(u.area, ar)} ${t("م²", "m²")}` : null], [t("الغرف", "Rooms"), u.rooms != null ? fmtNumber(u.rooms, ar) : null], [t("الحمامات", "Bathrooms"), u.bathrooms != null ? fmtNumber(u.bathrooms, ar) : null],
              [t("الحالة الفنية", "Condition"), u.condition], [t("سعر الوحدة", "Unit price"), u.price != null ? fmtMoney(u.price, ar) : null], [t("نظام السداد", "Payment plan"), u.paymentPlan],
              [t("تاريخ الشراء", "Purchase date"), u.purchaseDate ? fmtDate(u.purchaseDate, ar) : null], [t("تاريخ التسليم", "Delivery date"), u.deliveryDate ? fmtDate(u.deliveryDate, ar) : null], [t("ملاحظات", "Notes"), u.notes],
            ]} />
          </Panel>
          <Panel title={t("المالك الحالي", "Current owner")}>
            {owner ? <div className="flex flex-col gap-3">
              <Link href={`/owners/${owner.id}`} className="text-[17px] font-semibold hover:text-gold-ink">{owner.fullName}</Link>
              <span dir="ltr" className="subtle text-start">{owner.phone ?? "—"}</span><span dir="ltr" className="subtle text-start">{owner.email}</span>
              <button className="btn btn-sm self-start" onClick={() => setRequest(true)}><ConciergeBell aria-hidden />{t("طلب خدمة لهذه الوحدة", "Request a service for this unit")}</button>
            </div> : <p className="subtle">{t("الوحدة غير مسجلة باسم مالك. استخدم «تسجيل مالك» لربطها بمالك مسجل.", "This unit isn't registered to an owner. Use “Assign owner” to link it to a registered owner.")}</p>}
          </Panel>
        </div>}
        {tab === "ownership" && <>
          <Section title={t("سجل الملكية", "Ownership history")}>
            <DataTable rows={q.data.ownership} empty={{ title: t("لا يوجد سجل ملكية لهذه الوحدة", "No ownership history for this unit") }} columns={[
              { key: "owner", header: t("المالك", "Owner"), value: s => s.owner.fullName, render: s => <Link className="cell-main hover:text-gold-ink" href={`/owners/${s.owner.id}`}>{s.owner.fullName}</Link> },
              { key: "validFrom", header: t("من", "From"), render: s => fmtDate(s.validFrom, ar) }, { key: "validTo", header: t("إلى", "To"), render: s => s.current ? <Badge tone="ok">{t("المالك الحالي", "Current owner")}</Badge> : fmtDate(s.validTo, ar) },
              { key: "purchasedAt", header: t("الشراء", "Purchased"), render: s => fmtDate(s.purchasedAt, ar) }, { key: "deliveredAt", header: t("التسليم", "Delivered"), render: s => fmtDate(s.deliveredAt, ar) },
            ]} />
          </Section>
          <Panel title={t("عقود الوحدة", "Unit contracts")}><Documents docs={q.data.ownership.filter(s => s.contractUrl).map(s => ({ label: t("عقد ", "Contract — ") + s.owner.fullName, url: s.contractUrl, note: fmtDate(s.validFrom, ar) }))} empty={t("لا توجد عقود مرفوعة لهذه الوحدة", "No contracts uploaded for this unit")} /></Panel>
        </>}
        {tab === "requests" && <Section title={t("طلبات الخدمة والصيانة", "Service and maintenance requests")} actions={owner ? <button className="btn btn-sm btn-primary" onClick={() => setRequest(true)}><ConciergeBell aria-hidden />{t("طلب جديد", "New request")}</button> : undefined}>
          <DataTable rows={q.data.requests} onRowClick={r => router.push(r.taskId ? `/tasks/${r.taskId}` : "/services")} empty={{ title: t("لا توجد طلبات لهذه الوحدة", "No requests for this unit") }} columns={[
            { key: "service", header: t("الخدمة", "Service"), render: r => <span><span className="cell-main">{r.service}</span><span className="cell-sub">{r.category}</span></span> },
            { key: "owner", header: t("صاحب الطلب", "Requested by"), value: r => r.owner.fullName, render: r => r.owner.fullName },
            { key: "worker", header: t("العامل", "Worker"), value: r => r.worker?.fullName, render: r => r.worker?.fullName ?? <span className="subtle">{t("غير مسند", "Unassigned")}</span> },
            { key: "scheduledAt", header: t("الموعد", "Scheduled"), render: r => fmtDateTime(r.scheduledAt, ar) }, { key: "endedAt", header: t("انتهى", "Finished"), render: r => fmtDateTime(r.endedAt, ar) },
            { key: "ownerRating", header: t("التقييم", "Rating"), render: r => <Stars value={r.ownerRating} /> }, { key: "state", header: t("الحالة", "Status"), render: r => <Status code={r.state} /> },
          ]} />
        </Section>}
        {tab === "visitors" && <Section title={t("سجل دخول الزوار للوحدة", "Gate entries for this unit")}>
          <DataTable rows={q.data.visitors} empty={{ title: t("لا يوجد زوار مسجلون لهذه الوحدة", "No visitors logged for this unit") }} columns={[
            { key: "name", header: t("الزائر", "Visitor"), render: v => <span className="cell-main">{v.name ?? "—"}</span> }, { key: "reason", header: t("السبب", "Reason"), render: v => v.reason ?? "—" },
            { key: "qrInviteId", header: t("طريقة الدخول", "Entry type"), render: v => v.qrInviteId ? <Badge tone="info" plain>QR</Badge> : <Badge plain>{t("يدوي", "Manual")}</Badge> },
            { key: "plateNumber", header: t("اللوحة", "Plate"), render: v => v.plateNumber ?? "—" }, { key: "enteredAt", header: t("الدخول", "Entry"), render: v => fmtDateTime(v.enteredAt, ar) },
            { key: "exitedAt", header: t("الخروج", "Exit"), render: v => v.exitedAt ? fmtDateTime(v.exitedAt, ar) : <Badge tone="info">{t("بالداخل", "Inside")}</Badge> },
          ]} />
        </Section>}
        {tab === "cases" && <Section title={t("بلاغات السكان المرتبطة بالوحدة", "Resident cases for this unit")}>
          <DataTable rows={q.data.residentCases} onRowClick={() => router.push("/resident-live")} empty={{ title: t("لا توجد بلاغات", "No cases") }} columns={[
            { key: "kind", header: t("النوع", "Type"), render: c => codeLabel(c.kind, ar) }, { key: "details", header: t("التفاصيل", "Details"), render: c => <span className="line-clamp-2">{c.details}</span> },
            { key: "owner", header: t("المالك", "Owner") }, { key: "createdAt", header: t("التاريخ", "Date"), render: c => fmtDate(c.createdAt, ar) }, { key: "status", header: t("الحالة", "Status"), render: c => <Status code={c.status} /> },
          ]} />
        </Section>}
      </div>
      {editing && row && <RecordDrawer kind="units" row={row} hide={["ownerId"]} title={t("تعديل بيانات الوحدة", "Edit unit details")} onClose={() => setEditing(false)} />}
      {request && owner && <RecordDrawer kind="services" defaults={{ ownerId: owner.id, unitId: u.id }} title={t("طلب خدمة للوحدة ", "Service request for unit ") + u.number} onClose={() => setRequest(false)} />}
      {transfer && <TransferModal unitId={u.id} unitNumber={u.number} currentOwnerId={owner?.id} activeTasks={q.data.activeTasks} onClose={() => setTransfer(false)} />}
    </>
  );
}

function TransferModal({ unitId, unitNumber, currentOwnerId, activeTasks, onClose }: { unitId: string; unitNumber: string; currentOwnerId?: string; activeTasks: number; onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const owners = useControl("owners");
  const { busy, run } = useAction();
  const [ownerId, setOwnerId] = useState("");
  const [purchasedAt, setPurchased] = useState("");
  const [deliveredAt, setDelivered] = useState("");
  const [tried, setTried] = useState(false);
  const choices = (owners.data?.rows ?? []).filter(o => o.id !== currentOwnerId && o.accountStatus === "ACTIVE");
  const submit = async () => {
    setTried(true);
    if (!ownerId || (purchasedAt && deliveredAt && deliveredAt < purchasedAt)) return;
    const ok = await run(() => api.post(`/owners/units/${unitId}/transfer`, { newOwnerId: ownerId, ...(purchasedAt ? { purchasedAt } : {}), ...(deliveredAt ? { deliveredAt } : {}) }), t("تم تسجيل نقل الملكية", "Ownership transfer recorded"));
    if (ok) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("نقل ملكية الوحدة ", "Transfer unit ") + unitNumber} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy || activeTasks > 0} onClick={submit}>{busy ? t("جاري التسجيل…", "Recording…") : t("تسجيل النقل", "Record transfer")}</button></>}>
      <div className="form-grid">
        {activeTasks > 0 && <div className="wide"><Alert tone="warn">{t("توجد مهام جارية في هذه الوحدة. يجب إنهاؤها أو إلغاؤها قبل نقل الملكية.", "There are active tasks in this unit. They must be finished or cancelled before ownership can change.")}</Alert></div>}
        <Field label={t("المالك الجديد", "New owner")} required wide invalid={tried && !ownerId}>
          <select value={ownerId} onChange={e => setOwnerId(e.target.value)}>
            <option value="">{t("اختيار مالك مسجل", "Choose a registered owner")}</option>
            {choices.map(o => <option key={o.id} value={o.id}>{o.fullName}{o.code ? ` — ${o.code}` : ""}</option>)}
          </select>
        </Field>
        <Field label={t("تاريخ الشراء", "Purchase date")}><input type="date" value={purchasedAt} onChange={e => setPurchased(e.target.value)} /></Field>
        <Field label={t("تاريخ التسليم", "Delivery date")} invalid={tried && !!purchasedAt && !!deliveredAt && deliveredAt < purchasedAt} hint={tried && purchasedAt && deliveredAt && deliveredAt < purchasedAt ? t("التسليم لا يسبق الشراء", "Delivery can't be before purchase") : undefined}><input type="date" value={deliveredAt} onChange={e => setDelivered(e.target.value)} /></Field>
        <p className="wide subtle text-[12.5px]">{t("تُغلق فترة الملكية الحالية بتاريخ اليوم وتُفتح فترة جديدة للمالك المختار، ويبقى السجل السابق محفوظًا.", "The current ownership period closes today and a new one opens for the chosen owner. The earlier record is kept.")}</p>
      </div>
    </Modal>
  );
}
