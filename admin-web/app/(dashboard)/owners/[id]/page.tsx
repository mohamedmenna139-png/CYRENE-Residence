"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Building2, CalendarPlus, Car, ConciergeBell, Mail, Pencil, Phone, Printer, QrCode, Users } from "lucide-react";
import { useAdmin, useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDate, fmtDateTime, fmtMoney, fmtNumber, mediaSrc, useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, DL, Empty, ErrorState, Loading, Panel, Stars, Status, Tabs } from "@/components/ui/kit";
import { AccountPanel, Documents, PhotoAvatar, Section, type Account } from "@/components/data/Profile";
import { RecordDrawer } from "@/components/data/RecordDrawer";

type P = { owner: Row; account: Account; summary: Row; units: Row[]; ownershipHistory: Row[]; household: Row[]; vehicles: Row[]; payments: Row[]; requests: Row[]; complaints: Row[]; appointments: Row[]; invitations: Row[]; walkInVisitors: Row[]; bookings: Row[]; parcels: Row[]; residentCases: Row[]; documents: Row[] };
type Tab = "overview" | "units" | "family" | "vehicles" | "payments" | "requests" | "maintenance" | "complaints" | "visitors" | "bookings" | "appointments" | "account" | "documents";

export default function OwnerProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { t, ar } = useT();
  const router = useRouter();
  const q = useAdmin<P>(`owners/${id}`);
  const list = useControl("owners");
  const [tab, setTab] = useState<Tab>("overview");
  const [editing, setEditing] = useState(false);
  const [drawer, setDrawer] = useState<null | "unit" | "request" | "payment" | "complaint" | "appointment" | "booking">(null);
  if (q.isLoading) return <div className="panel"><Loading rows={8} /></div>;
  if (q.isError || !q.data) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const p = q.data, o = p.owner, s = p.summary;
  const row = list.data?.rows.find(r => r.id === id);
  const n = (v: unknown) => fmtNumber(v, ar);
  const maintenance = p.requests.filter(r => r.task);
  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: "overview", label: t("نظرة عامة", "Overview") }, { key: "units", label: t("الوحدات", "Units"), count: p.units.length },
    { key: "family", label: t("أفراد الأسرة", "Family"), count: p.household.length }, { key: "vehicles", label: t("السيارات", "Vehicles"), count: p.vehicles.length },
    { key: "payments", label: t("المدفوعات والعقود", "Payments and contracts"), count: p.payments.length }, { key: "requests", label: t("طلبات الخدمة", "Service requests"), count: p.requests.length },
    { key: "maintenance", label: t("سجل الصيانة", "Maintenance history"), count: maintenance.length }, { key: "complaints", label: t("الشكاوى", "Complaints"), count: p.complaints.length },
    { key: "visitors", label: t("الدعوات والزوار", "Invitations and visitors"), count: p.invitations.length + p.walkInVisitors.length }, { key: "bookings", label: t("حجوزات المرافق", "Reservations"), count: p.bookings.length },
    { key: "appointments", label: t("المواعيد", "Appointments"), count: p.appointments.length }, { key: "account", label: t("إعدادات الحساب", "Account settings") },
    { key: "documents", label: t("المستندات", "Documents"), count: p.documents.length },
  ];
  const docLabel: Record<string, string> = { idPhotoUrl: t("الهوية / جواز السفر", "ID / passport"), contractUrl: t("عقد الملكية", "Ownership contract"), documentUrl: t("مستند إضافي", "Additional document"), ownershipContract: t("عقد وحدة", "Unit contract"), receiptUrl: t("إيصال دفع", "Payment receipt") };
  return (
    <>
      <nav className="crumbs no-print"><Link href="/owners">{t("الملاك", "Owners")}</Link><span>/</span><span>{o.fullName}</span></nav>
      <div className="profile-head mb-5">
        <PhotoAvatar kind="owners" id={o.id} name={o.fullName} url={o.profilePhotoUrl} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3"><h1>{o.fullName}</h1><Status code={p.account.status} /></div>
          <div className="profile-meta">
            <span>{o.code ? t("رقم المالك ", "Owner no. ") + o.code : t("بدون رقم مرجعي", "No reference number")}</span>
            {p.account.phone && <span><Phone aria-hidden /><span dir="ltr">{p.account.phone}</span></span>}
            <span><Mail aria-hidden /><span dir="ltr">{p.account.email}</span></span>
            <span><Building2 aria-hidden />{p.units.length ? p.units.map(u => u.number).join("، ") : t("لا توجد وحدة", "No unit")}</span>
          </div>
        </div>
        <div className="toolbar no-print">
          <button className="btn" onClick={() => window.print()}><Printer aria-hidden />{t("طباعة الملف", "Print profile")}</button>
          <button className="btn btn-primary" disabled={!row} onClick={() => setEditing(true)}><Pencil aria-hidden />{t("تعديل البيانات", "Edit details")}</button>
        </div>
      </div>
      <div className="ledger mb-5" style={{ "--cols": 5 } as React.CSSProperties}>
        <button onClick={() => setTab("units")} className="text-start"><span className="caption">{t("الوحدات المملوكة", "Owned units")}</span><span className="figure">{n(s.units)}</span></button>
        <button onClick={() => setTab("requests")} className="text-start"><span className="caption">{t("طلبات مفتوحة", "Open requests")}</span><span className="figure">{n(s.openRequests)}</span></button>
        <button onClick={() => setTab("complaints")} className="text-start"><span className="caption">{t("شكاوى مفتوحة", "Open complaints")}</span><span className="figure">{n(s.openComplaints)}</span></button>
        <button onClick={() => setTab("payments")} className="text-start"><span className="caption">{t("متأخرات مسجلة", "Recorded overdue")}</span><span className={`figure ${s.overdue ? "text-bad" : ""}`}>{fmtMoney(s.overdue, ar)}</span></button>
        <button onClick={() => setTab("maintenance")} className="text-start"><span className="caption">{t("متوسط تقييمه للخدمات", "Average service rating")}</span><span className="figure">{s.averageRating ?? "—"}</span></button>
      </div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      <div className="mt-5 flex flex-col gap-5">
        {tab === "overview" && <>
          <Panel title={t("البيانات الشخصية", "Personal information")}>
            <DL items={[
              [t("الاسم الكامل", "Full name"), o.fullName], [t("رقم المالك", "Owner reference"), o.code], [t("الرقم القومي / جواز السفر", "National ID / passport"), o.nationalId],
              [t("الجنسية", "Nationality"), o.nationality], [t("تاريخ الميلاد", "Date of birth"), o.birthDate ? `${fmtDate(o.birthDate, ar)}${o.age != null ? t(` (${o.age} سنة)`, ` (age ${o.age})`) : ""}` : null], [t("النوع", "Gender"), o.gender ? codeLabel(o.gender, ar) : null],
              [t("الهاتف الأساسي", "Primary phone"), p.account.phone ? <span dir="ltr">{p.account.phone}</span> : null], [t("هاتف إضافي", "Secondary phone"), o.secondaryPhone ? <span dir="ltr">{o.secondaryPhone}</span> : null], [t("البريد الإلكتروني", "Email"), <span dir="ltr">{p.account.email}</span>],
              [t("العنوان", "Address"), o.address], [t("جهة اتصال الطوارئ", "Emergency contact"), [o.emergencyContactName, o.emergencyContact].filter(Boolean).join(" — ") || null], [t("ملاحظات", "Notes"), o.notes],
            ]} />
          </Panel>
          <div className="grid gap-5 lg:grid-cols-2">
            <Section title={t("أحدث طلبات الخدمة", "Latest service requests")} actions={<button className="btn btn-sm" onClick={() => setDrawer("request")}><ConciergeBell aria-hidden />{t("طلب جديد", "New request")}</button>}>
              <RequestTable rows={p.requests.slice(0, 5)} compact />
            </Section>
            <Section title={t("آخر المدفوعات", "Latest payments")} actions={<button className="btn btn-sm" onClick={() => setDrawer("payment")}>{t("تسجيل دفعة", "Record payment")}</button>}>
              <PaymentTable rows={p.payments.slice(0, 5)} />
            </Section>
          </div>
        </>}
        {tab === "units" && <>
          <Section title={t("الوحدات الحالية", "Current units")} actions={<button className="btn btn-sm" onClick={() => setDrawer("unit")}><Building2 aria-hidden />{t("إضافة وحدة", "Add unit")}</button>}>
            <DataTable rows={p.units} onRowClick={u => router.push(`/units/${u.id}`)} empty={{ title: t("لا توجد وحدات مسجلة لهذا المالك", "No units are registered to this owner") }} columns={[
              { key: "number", header: t("الوحدة", "Unit"), render: u => <span className="cell-main">{u.number}</span> }, { key: "type", header: t("النوع", "Type"), render: u => codeLabel(u.type, ar) },
              { key: "building", header: t("المبنى", "Building"), render: u => u.building ?? "—" }, { key: "block", header: t("البلوك", "Block"), render: u => u.block ?? "—" }, { key: "zone", header: t("المنطقة", "Zone"), render: u => u.zone ?? "—" },
              { key: "area", header: t("المساحة م²", "Area m²"), num: true, render: u => u.area ? n(u.area) : "—" }, { key: "deliveryDate", header: t("التسليم", "Delivery"), render: u => fmtDate(u.deliveryDate, ar) },
            ]} />
          </Section>
          <Section title={t("سجل الملكية", "Ownership history")}>
            <DataTable rows={p.ownershipHistory} empty={{ title: t("لا يوجد سجل ملكية", "No ownership history") }} columns={[
              { key: "unit", header: t("الوحدة", "Unit"), render: h => <Link className="cell-main hover:text-gold-ink" href={`/units/${h.unitId}`} onClick={e => e.stopPropagation()}>{h.unit}</Link> },
              { key: "validFrom", header: t("من", "From"), render: h => fmtDate(h.validFrom, ar) }, { key: "validTo", header: t("إلى", "To"), render: h => h.validTo ? fmtDate(h.validTo, ar) : <Badge tone="ok">{t("المالك الحالي", "Current owner")}</Badge> },
              { key: "purchasedAt", header: t("الشراء", "Purchased"), render: h => fmtDate(h.purchasedAt, ar) }, { key: "deliveredAt", header: t("التسليم", "Delivered"), render: h => fmtDate(h.deliveredAt, ar) },
            ]} />
          </Section>
        </>}
        {tab === "family" && <Section title={t("أفراد الأسرة المصرح لهم", "Authorised family members")}>
          <DataTable rows={p.household} empty={{ title: t("لا يوجد أفراد أسرة مسجلون", "No family members registered"), body: t("يضيف المالك أفراد أسرته من تطبيق الملاك.", "Owners add their family members from the owner app.") }} columns={[
            { key: "fullName", header: t("الاسم", "Name"), render: h => <span className="cell-main">{h.fullName}</span> }, { key: "relationship", header: t("صلة القرابة", "Relationship") },
            { key: "phone", header: t("الهاتف", "Phone"), render: h => <span dir="ltr">{h.phone ?? "—"}</span> }, { key: "email", header: t("البريد", "Email"), render: h => <span dir="ltr">{h.email}</span> },
            { key: "permissions", header: t("الصلاحيات", "Permissions"), sortable: false, render: h => h.permissions.length ? <span className="flex flex-wrap gap-1">{h.permissions.map((x: string) => <Badge key={x} plain>{x}</Badge>)}</span> : <span className="subtle">{t("بدون صلاحيات", "None")}</span> },
            { key: "status", header: t("الحساب", "Account"), render: h => <Status code={h.status} /> },
          ]} />
        </Section>}
        {tab === "vehicles" && <Section title={t("السيارات المسجلة", "Registered vehicles")}>
          <DataTable rows={p.vehicles} empty={{ title: t("لا توجد سيارات مسجلة", "No vehicles registered") }} columns={[
            { key: "plateNumber", header: t("رقم اللوحة", "Plate number"), render: v => <span className="cell-main inline-flex items-center gap-2"><Car size={15} aria-hidden />{v.plateNumber}</span> },
            { key: "model", header: t("الطراز", "Model"), render: v => v.model ?? "—" }, { key: "color", header: t("اللون", "Colour"), render: v => v.color ?? "—" }, { key: "createdAt", header: t("تاريخ التسجيل", "Registered"), render: v => fmtDate(v.createdAt, ar) },
          ]} />
        </Section>}
        {tab === "payments" && <>
          <div className="ledger" style={{ "--cols": 3 } as React.CSSProperties}>
            <div><span className="caption">{t("إجمالي المدفوع", "Total paid")}</span><span className="figure">{fmtMoney(s.paid, ar)}</span></div>
            <div><span className="caption">{t("مستحق", "Due")}</span><span className="figure">{fmtMoney(s.pending, ar)}</span></div>
            <div><span className="caption">{t("متأخر السداد", "Overdue")}</span><span className={`figure ${s.overdue ? "text-bad" : ""}`}>{fmtMoney(s.overdue, ar)}</span></div>
          </div>
          <Section title={t("سجل المدفوعات", "Payment ledger")} actions={<button className="btn btn-sm btn-primary" onClick={() => setDrawer("payment")}>{t("تسجيل دفعة", "Record payment")}</button>}><PaymentTable rows={p.payments} /></Section>
          <Section title={t("العقود", "Contracts")}><div className="panel-body"><Documents docs={[{ label: docLabel.contractUrl, url: o.contractUrl }, ...p.documents.filter(d => d.key === "ownershipContract").map(d => ({ label: docLabel.ownershipContract, url: d.url, note: d.unit }))]} empty={t("لا توجد عقود مرفوعة", "No contracts uploaded")} /></div></Section>
        </>}
        {tab === "requests" && <Section title={t("طلبات الخدمة", "Service requests")} actions={<button className="btn btn-sm btn-primary" onClick={() => setDrawer("request")}><ConciergeBell aria-hidden />{t("طلب خدمة جديد", "New service request")}</button>}><RequestTable rows={p.requests} /></Section>}
        {tab === "maintenance" && <Section title={t("الأعمال المنفذة في وحدات المالك", "Work carried out for this owner")}>
          <DataTable rows={maintenance} onRowClick={r => router.push(`/tasks/${r.task.id}`)} empty={{ title: t("لا توجد أعمال منفذة بعد", "No work carried out yet") }} columns={[
            { key: "service", header: t("الخدمة", "Service"), render: r => <span className="cell-main">{r.service}</span> }, { key: "unit", header: t("الوحدة", "Unit") },
            { key: "worker", header: t("العامل", "Worker"), value: r => r.task.worker.fullName, render: r => r.task.worker.fullName },
            { key: "startedAt", header: t("بدأ", "Started"), value: r => r.task.startedAt, render: r => fmtDateTime(r.task.startedAt, ar) }, { key: "endedAt", header: t("انتهى", "Finished"), value: r => r.task.endedAt, render: r => fmtDateTime(r.task.endedAt, ar) },
            { key: "evidence", header: t("صور قبل / بعد", "Before / after"), sortable: false, render: r => <span className="flex gap-1.5">{[r.task.beforePhotoUrl, r.task.afterPhotoUrl].map((u, i) => u ? <img key={i} src={mediaSrc(u)!} alt="" className="w-9 h-9 rounded object-cover border border-line" /> : <span key={i} className="w-9 h-9 rounded border border-dashed border-line" />)}</span> },
            { key: "approval", header: t("الاعتماد", "Approval"), render: r => <Status code={r.task.approvalStatus} /> }, { key: "rating", header: t("التقييم", "Rating"), render: r => <Stars value={r.task.ownerRating} /> },
          ]} />
        </Section>}
        {tab === "complaints" && <Section title={t("الشكاوى المقدمة منه أو ضده", "Complaints by or about this owner")} actions={<button className="btn btn-sm" onClick={() => setDrawer("complaint")}>{t("تسجيل شكوى", "Log complaint")}</button>}>
          <DataTable rows={p.complaints} onRowClick={() => router.push("/complaints")} empty={{ title: t("لا توجد شكاوى", "No complaints") }} columns={[
            { key: "subject", header: t("الموضوع", "Subject"), render: c => <span><span className="cell-main">{c.subject}</span><span className="cell-sub line-clamp-1">{c.description}</span></span> },
            { key: "direction", header: t("الاتجاه", "Direction"), render: c => <Status code={c.direction ?? "FROM_OWNER"} /> }, { key: "severity", header: t("الأهمية", "Severity"), render: c => <Status code={c.severity} /> },
            { key: "status", header: t("الحالة", "Status"), render: c => <Status code={c.status} /> }, { key: "createdAt", header: t("التاريخ", "Date"), render: c => fmtDate(c.createdAt, ar) },
          ]} />
        </Section>}
        {tab === "visitors" && <>
          <Section title={t("دعوات QR", "QR invitations")} actions={<Link className="btn btn-sm" href={`/invitations?new=1&owner=${o.id}`}><QrCode aria-hidden />{t("دعوة جديدة", "New invitation")}</Link>}>
            <DataTable rows={p.invitations} onRowClick={() => router.push("/invitations")} empty={{ title: t("لم يصدر المالك دعوات", "This owner hasn't issued invitations") }} columns={[
              { key: "guestName", header: t("الزائر", "Guest"), render: i => <span className="cell-main">{i.guestName}</span> }, { key: "maxGuests", header: t("الأفراد", "People"), num: true },
              { key: "createdAt", header: t("أُصدرت", "Issued"), render: i => i.createdAt ? fmtDate(i.createdAt, ar) : <span className="subtle">{t("غير مسجل", "Not recorded")}</span> },
              { key: "validTo", header: t("صالحة حتى", "Valid until"), render: i => fmtDateTime(i.validTo, ar) }, { key: "enteredAt", header: t("الدخول", "Entry"), render: i => fmtDateTime(i.enteredAt, ar) },
              { key: "status", header: t("الحالة", "Status"), render: i => <Status code={i.status} /> },
            ]} />
          </Section>
          <Section title={t("زوار بدون دعوة سجلتهم البوابة لوحداته", "Walk-in visitors logged at the gate for this owner's units")}>
            <DataTable rows={p.walkInVisitors} empty={{ title: t("لا يوجد زوار مسجلون", "No visitors logged") }} columns={[
              { key: "name", header: t("الزائر", "Visitor"), render: v => <span className="cell-main">{v.name ?? "—"}</span> }, { key: "reason", header: t("السبب", "Reason") }, { key: "unit", header: t("الوحدة", "Unit") },
              { key: "plateNumber", header: t("اللوحة", "Plate") }, { key: "enteredAt", header: t("الدخول", "Entry"), render: v => fmtDateTime(v.enteredAt, ar) }, { key: "exitedAt", header: t("الخروج", "Exit"), render: v => v.exitedAt ? fmtDateTime(v.exitedAt, ar) : <Badge tone="info">{t("بالداخل", "Inside")}</Badge> },
            ]} />
          </Section>
        </>}
        {tab === "bookings" && <Section title={t("حجوزات المرافق", "Facility reservations")} actions={<button className="btn btn-sm" onClick={() => setDrawer("booking")}><CalendarPlus aria-hidden />{t("حجز نيابة عنه", "Book on their behalf")}</button>}>
          <DataTable rows={p.bookings} onRowClick={() => router.push("/facilities")} empty={{ title: t("لا توجد حجوزات", "No reservations") }} columns={[
            { key: "facility", header: t("المرفق", "Facility"), render: b => <span className="cell-main">{b.facility}</span> }, { key: "startsAt", header: t("من", "From"), render: b => fmtDateTime(b.startsAt, ar) },
            { key: "endsAt", header: t("إلى", "To"), render: b => fmtDateTime(b.endsAt, ar) }, { key: "status", header: t("الحالة", "Status"), render: b => <Status code={b.status} /> },
          ]} />
        </Section>}
        {tab === "appointments" && <Section title={t("المواعيد مع الإدارة", "Appointments with management")} actions={<button className="btn btn-sm" onClick={() => setDrawer("appointment")}><CalendarPlus aria-hidden />{t("موعد جديد", "New appointment")}</button>}>
          <DataTable rows={p.appointments} onRowClick={() => router.push("/appointments")} empty={{ title: t("لا توجد مواعيد", "No appointments") }} columns={[
            { key: "requestedAt", header: t("الموعد", "When"), render: a => <span className="cell-main">{fmtDateTime(a.requestedAt, ar)}</span> }, { key: "notes", header: t("التفاصيل", "Details"), render: a => a.notes ?? "—" },
            { key: "status", header: t("الحالة", "Status"), render: a => <Status code={a.status} /> },
          ]} />
        </Section>}
        {tab === "account" && <AccountPanel kind="owners" id={o.id} account={p.account} />}
        {tab === "documents" && <Panel title={t("المستندات المرفوعة", "Uploaded documents")} actions={<button className="btn btn-sm" disabled={!row} onClick={() => setEditing(true)}>{t("رفع أو تغيير", "Upload or replace")}</button>}>
          <Documents docs={[{ label: t("الصورة الشخصية", "Profile photo"), url: o.profilePhotoUrl }, ...p.documents.map(d => ({ label: docLabel[d.key] ?? d.key, url: d.url, note: d.unit ?? d.reference }))]} empty={t("لا توجد مستندات مرفوعة لهذا المالك", "No documents uploaded for this owner")} />
        </Panel>}
      </div>
      {editing && row && <RecordDrawer kind="owners" row={row} title={t("تعديل بيانات المالك", "Edit owner details")} onClose={() => setEditing(false)} />}
      {drawer === "unit" && <RecordDrawer kind="units" defaults={{ ownerId: o.id }} title={t("إضافة وحدة لهذا المالك", "Add a unit for this owner")} onClose={() => setDrawer(null)} />}
      {drawer === "request" && <RecordDrawer kind="services" defaults={{ ownerId: o.id }} title={t("طلب خدمة جديد", "New service request")} onClose={() => setDrawer(null)} />}
      {drawer === "payment" && <RecordDrawer kind="payments" defaults={{ ownerId: o.id }} title={t("تسجيل دفعة", "Record a payment")} onClose={() => setDrawer(null)} />}
      {drawer === "complaint" && <RecordDrawer kind="complaints" defaults={{ ownerId: o.id }} title={t("تسجيل شكوى", "Log a complaint")} onClose={() => setDrawer(null)} />}
      {drawer === "appointment" && <RecordDrawer kind="appointments" defaults={{ ownerId: o.id }} title={t("موعد جديد", "New appointment")} onClose={() => setDrawer(null)} />}
      {drawer === "booking" && <RecordDrawer kind="bookings" defaults={{ ownerId: o.id }} title={t("حجز مرفق نيابة عن المالك", "Reserve a facility for this owner")} onClose={() => setDrawer(null)} />}
    </>
  );
}

function RequestTable({ rows, compact }: { rows: Row[]; compact?: boolean }) {
  const { t, ar } = useT();
  const router = useRouter();
  return <DataTable rows={rows} pageSize={compact ? 5 : 25} onRowClick={r => (r.task ? router.push(`/tasks/${r.task.id}`) : router.push("/services"))} empty={{ title: t("لا توجد طلبات خدمة", "No service requests") }} columns={[
    { key: "service", header: t("الخدمة", "Service"), render: r => <span className="cell-main">{r.service}</span> },
    { key: "scheduledAt", header: t("الموعد", "Scheduled"), render: r => fmtDateTime(r.scheduledAt, ar) },
    ...(compact ? [] : [{ key: "unit", header: t("الوحدة", "Unit"), render: (r: Row) => r.unit ?? "—" }, { key: "worker", header: t("العامل", "Worker"), value: (r: Row) => r.task?.worker.fullName, render: (r: Row) => r.task?.worker.fullName ?? <span className="subtle">{t("غير مسند", "Unassigned")}</span> }, { key: "priority", header: t("الأولوية", "Priority"), render: (r: Row) => <Status code={r.priority} /> }]),
    { key: "state", header: t("الحالة", "Status"), render: r => <Status code={r.state} /> },
  ]} />;
}

function PaymentTable({ rows }: { rows: Row[] }) {
  const { t, ar } = useT();
  return <DataTable rows={rows} empty={{ title: t("لا توجد مدفوعات مسجلة", "No payments recorded") }} columns={[
    { key: "dueDate", header: t("الاستحقاق", "Due"), render: p => fmtDate(p.dueDate, ar) }, { key: "amount", header: t("المبلغ", "Amount"), num: true, render: p => <b className="num">{fmtMoney(p.amount, ar)}</b> },
    { key: "description", header: t("البيان", "Description"), render: p => p.description ?? p.reference ?? "—" }, { key: "paidAt", header: t("السداد", "Paid on"), render: p => fmtDate(p.paidAt, ar) },
    { key: "status", header: t("الحالة", "Status"), render: p => <span className="flex items-center gap-1.5"><Status code={p.status} />{p.pastDue && <Badge tone="warn" plain>{t("تجاوز الاستحقاق", "Past due")}</Badge>}</span> },
  ]} />;
}
