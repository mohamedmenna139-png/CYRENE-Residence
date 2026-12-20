"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, LogOut, MapPin, Package, Plus, QrCode, Search, UserPlus } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDateTime, fmtNumber, mediaSrc, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Avatar, Badge, Chips, ErrorState, Field, Loading, Modal, PageHeader, Panel, Status, Tabs, useAction, useFeedback } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";

type Tab = "gate" | "officers" | "shifts" | "patrols" | "parcels";
const cairoDay = (d: Date | string) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });

export default function SecurityCentrePage() {
  const { t, ar } = useT();
  const [tab, setTab] = useState<Tab>("gate");
  const visitors = useControl("visitors", { refetch: 20_000 });
  const staff = useControl("security-staff");
  const incidents = useControl("incidents");
  const emergencies = useControl("emergencies", { refetch: 20_000 });
  const today = cairoDay(new Date());
  const v = visitors.data?.rows ?? [];
  const n = (x: number | undefined) => (x === undefined ? "—" : fmtNumber(x, ar));
  const ready = (q: { data?: unknown }) => q.data !== undefined;
  return (
    <>
      <PageHeader title={t("مركز الأمن", "Security centre")} description={t("حركة البوابة الآن، وأفراد الأمن وورديات العمل والدوريات والطرود.", "What's happening at the gate now, officers on shift, patrols and parcels.")}
        actions={<><Link className="btn" href="/invitations"><QrCode aria-hidden />{t("دعوات QR", "QR invitations")}</Link><Link className="btn" href="/incidents">{t("الحوادث", "Incidents")}</Link><Link className="btn" href="/emergencies">{t("الطوارئ", "Emergencies")}</Link></>} />
      <div className="ledger mb-5" style={{ "--cols": 5 } as React.CSSProperties}>
        <button className="text-start" onClick={() => setTab("gate")}><span className="caption">{t("زوار بالداخل الآن", "Visitors inside now")}</span><span className="figure">{ready(visitors) ? n(v.filter(x => !x.exitedAt).length) : "—"}</span></button>
        <button className="text-start" onClick={() => setTab("gate")}><span className="caption">{t("دخول اليوم", "Entries today")}</span><span className="figure">{ready(visitors) ? n(v.filter(x => cairoDay(x.enteredAt) === today).length) : "—"}</span><span className="note">{t(`منها ${v.filter(x => x.qrInviteId && cairoDay(x.enteredAt) === today).length} بدعوة QR`, `${v.filter(x => x.qrInviteId && cairoDay(x.enteredAt) === today).length} with a QR invitation`)}</span></button>
        <button className="text-start" onClick={() => setTab("officers")}><span className="caption">{t("أفراد في الخدمة", "Officers on duty")}</span><span className="figure">{ready(staff) ? n(staff.data!.rows.filter(s => s.onDuty).length) : "—"}</span><span className="note">{t(`من ${staff.data?.rows.length ?? 0}`, `of ${staff.data?.rows.length ?? 0}`)}</span></button>
        <Link href="/incidents"><span className="caption">{t("حوادث مفتوحة", "Open incidents")}</span><span className="figure">{ready(incidents) ? n(incidents.data!.rows.filter(i => i.status !== "RESOLVED").length) : "—"}</span></Link>
        <Link href="/emergencies"><span className="caption">{t("بلاغات طوارئ مفتوحة", "Open emergencies")}</span><span className={`figure ${emergencies.data?.rows.some(e => e.status !== "RESOLVED") ? "text-bad" : ""}`}>{ready(emergencies) ? n(emergencies.data!.rows.filter(e => e.status !== "RESOLVED").length) : "—"}</span></Link>
      </div>
      <Tabs value={tab} onChange={setTab} tabs={[
        { key: "gate", label: t("البوابة", "Gate") }, { key: "officers", label: t("أفراد الأمن", "Officers"), count: staff.data?.rows.length },
        { key: "shifts", label: t("الورديات", "Shifts") }, { key: "patrols", label: t("الدوريات ونقاط التفتيش", "Patrols and checkpoints") }, { key: "parcels", label: t("الطرود", "Parcels") },
      ]} />
      <div className="mt-5">
        {tab === "gate" && <Gate rows={v} q={visitors} />}
        {tab === "officers" && <Officers />}
        {tab === "shifts" && <Shifts />}
        {tab === "patrols" && <Patrols />}
        {tab === "parcels" && <Parcels />}
      </div>
    </>
  );
}

function Gate({ rows, q }: { rows: Row[]; q: ReturnType<typeof useControl> }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const [entry, setEntry] = useState(false);
  const [range, setRange] = useState<"today" | "week" | "all">("today");
  const [search, setSearch] = useState("");
  const inside = rows.filter(r => !r.exitedAt);
  const since = range === "today" ? cairoDay(new Date()) : range === "week" ? cairoDay(new Date(Date.now() - 6 * 86400000)) : "";
  const log = rows.filter(r => (!since || cairoDay(r.enteredAt) >= since) && matches(r, search, ["name", "reason", "plateNumber", "unitNumber"]));
  const exit = async (r: Row) => {
    if (!await confirm({ title: t("تسجيل خروج ", "Record exit for ") + (r.name ?? t("الزائر", "visitor")) + "؟", confirm: t("تسجيل الخروج", "Record exit") })) return;
    if (await run(() => api.patch(`/security/visitors/${r.id}/exit`), t("تم تسجيل الخروج", "Exit recorded"))) await qc.invalidateQueries();
  };
  if (q.isLoading) return <div className="panel"><Loading /></div>;
  if (q.isError) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  return (
    <div className="flex flex-col gap-5">
      <Panel flush title={t("بالداخل الآن", "Inside now")} description={t("زوار دخلوا ولم يُسجَّل خروجهم.", "Visitors who entered and haven't been checked out.")}
        actions={<button className="btn btn-sm btn-primary" onClick={() => setEntry(true)}><UserPlus aria-hidden />{t("تسجيل دخول يدوي", "Log a walk-in")}</button>}>
        <DataTable rows={inside} initialSort={{ key: "enteredAt", dir: -1 }} empty={{ title: t("لا يوجد زوار بالداخل", "No visitors inside") }} columns={[
          { key: "name", header: t("الزائر", "Visitor"), render: r => <span><span className="cell-main">{r.name ?? "—"}</span>{r.reason && <span className="cell-sub">{r.reason}</span>}</span> },
          { key: "unitNumber", header: t("الوحدة", "Unit"), render: r => r.unitId ? <Link className="hover:text-gold-ink" href={`/units/${r.unitId}`}>{r.unitNumber}</Link> : "—" },
          { key: "qrInviteId", header: t("طريقة الدخول", "Entry"), render: r => r.qrInviteId ? <Badge tone="info" plain>QR</Badge> : <Badge plain>{t("يدوي", "Manual")}</Badge> },
          { key: "plateNumber", header: t("اللوحة", "Plate"), render: r => r.plateNumber ?? "—" }, { key: "enteredAt", header: t("الدخول", "Entered"), render: r => fmtDateTime(r.enteredAt, ar) },
          { key: "exit", header: "", sortable: false, render: r => <button className="btn btn-sm" disabled={busy} onClick={() => exit(r)}><LogOut aria-hidden />{t("خروج", "Exit")}</button> },
        ]} />
      </Panel>
      <Panel flush title={t("سجل البوابة", "Gate log")} actions={<div className="flex flex-wrap items-center gap-2">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("اسم أو لوحة أو وحدة", "Name, plate or unit")} aria-label={t("بحث في سجل البوابة", "Search gate log")} /></div>
        <Chips value={range} onChange={setRange} items={[{ key: "today", label: t("اليوم", "Today") }, { key: "week", label: t("آخر 7 أيام", "Last 7 days") }, { key: "all", label: t("الكل", "All") }]} />
        <ExportButtons title={t("سجل البوابة", "Gate log")} file="cyrene-gate-log" rows={log} columns={[{ header: t("الزائر", "Visitor"), value: r => r.name }, { header: t("السبب", "Reason"), value: r => r.reason }, { header: t("الوحدة", "Unit"), value: r => r.unitNumber }, { header: t("اللوحة", "Plate"), value: r => r.plateNumber }, { header: t("طريقة الدخول", "Entry"), value: r => (r.qrInviteId ? "QR" : t("يدوي", "Manual")) }, { header: t("الدخول", "Entered"), value: r => fmtDateTime(r.enteredAt, ar) }, { header: t("الخروج", "Exited"), value: r => fmtDateTime(r.exitedAt, ar) }]} />
      </div>}>
        <DataTable rows={log} initialSort={{ key: "enteredAt", dir: -1 }} empty={{ title: t("لا توجد حركة في هذه الفترة", "No gate activity in this period") }} columns={[
          { key: "name", header: t("الزائر", "Visitor"), render: r => <span className="cell-main">{r.name ?? "—"}</span> }, { key: "reason", header: t("السبب", "Reason"), render: r => r.reason ?? "—" },
          { key: "unitNumber", header: t("الوحدة", "Unit"), render: r => r.unitNumber ?? "—" }, { key: "qrInviteId", header: t("الدخول", "Entry"), render: r => r.qrInviteId ? "QR" : t("يدوي", "Manual") },
          { key: "enteredAt", header: t("دخل", "Entered"), render: r => fmtDateTime(r.enteredAt, ar) }, { key: "exitedAt", header: t("خرج", "Exited"), render: r => r.exitedAt ? fmtDateTime(r.exitedAt, ar) : <Badge tone="info">{t("بالداخل", "Inside")}</Badge> },
        ]} />
      </Panel>
      {entry && <WalkIn onClose={() => setEntry(false)} />}
    </div>
  );
}

function WalkIn({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const units = useControl("units");
  const { busy, run } = useAction();
  const [f, setF] = useState({ name: "", reason: "", plateNumber: "", unitId: "" });
  const [tried, setTried] = useState(false);
  const save = async () => {
    setTried(true);
    if (!f.name.trim()) return;
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));
    if (await run(() => api.post("/security/visitors", body), t("تم تسجيل الدخول", "Entry logged"))) { await qc.invalidateQueries(); onClose(); }
  };
  return (
    <Modal title={t("تسجيل دخول زائر بدون دعوة", "Log a visitor without an invitation")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={save}><DoorOpen aria-hidden />{t("تسجيل الدخول", "Log entry")}</button></>}>
      <div className="form-grid">
        <Field label={t("اسم الزائر", "Visitor name")} required invalid={tried && !f.name.trim()}><input value={f.name} maxLength={120} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t("الوحدة المقصودة", "Visiting unit")}><select value={f.unitId} onChange={e => setF({ ...f, unitId: e.target.value })}><option value="">{t("غير محددة", "Not specified")}</option>{(units.data?.rows ?? []).map(u => <option key={u.id} value={u.id}>{[u.building, u.number].filter(Boolean).join(" / ")}{u.ownerName ? ` — ${u.ownerName}` : ""}</option>)}</select></Field>
        <Field label={t("سبب الزيارة", "Reason")}><input value={f.reason} maxLength={200} onChange={e => setF({ ...f, reason: e.target.value })} /></Field>
        <Field label={t("رقم اللوحة", "Plate number")}><input value={f.plateNumber} maxLength={20} onChange={e => setF({ ...f, plateNumber: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function Officers() {
  const { t } = useT();
  const router = useRouter();
  const q = useControl("security-staff");
  const [adding, setAdding] = useState(false);
  return (
    <Panel flush title={t("أفراد الأمن", "Security officers")} actions={<button className="btn btn-sm btn-primary" onClick={() => setAdding(true)}><Plus aria-hidden />{t("إضافة فرد أمن", "Add officer")}</button>}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={q.data?.rows ?? []} onRowClick={r => router.push(`/security/staff/${r.id}`)} empty={{ title: t("لا يوجد أفراد أمن مسجلون", "No security officers registered") }} columns={[
          { key: "fullName", header: t("الاسم", "Name"), render: r => <span className="flex items-center gap-3"><Avatar name={r.fullName} url={r.profilePhotoUrl} size={34} /><span><span className="cell-main">{r.fullName}</span><span className="cell-sub">{r.code ?? ""}</span></span></span> },
          { key: "phone", header: t("الهاتف", "Phone"), render: r => <span dir="ltr">{r.phone ?? "—"}</span> }, { key: "email", header: t("البريد", "Email"), render: r => <span dir="ltr">{r.email}</span> },
          { key: "onDuty", header: t("الآن", "Now"), value: r => (r.onDuty ? 1 : 0), render: r => r.onDuty ? <Badge tone="ok">{t("في الخدمة", "On duty")}</Badge> : <span className="subtle">{t("خارج الخدمة", "Off duty")}</span> },
          { key: "accountStatus", header: t("الحساب", "Account"), render: r => <Status code={r.accountStatus} /> },
        ]} />
      )}
      {adding && <RecordDrawer kind="security-staff" title={t("إضافة فرد أمن", "Add security officer")} onClose={() => setAdding(false)} onSaved={id => router.push(`/security/staff/${id}`)} />}
    </Panel>
  );
}

function Shifts() {
  const { t, ar } = useT();
  const q = useQuery({ queryKey: ["security", "shifts"], queryFn: () => api.get<Row[]>("/security/shifts") });
  const hours = (r: Row) => Math.round((((r.endedAt ? +new Date(r.endedAt) : Date.now()) - +new Date(r.startedAt)) / 3600000) * 10) / 10;
  return (
    <Panel flush title={t("ورديات الأمن", "Security shifts")} description={t("يبدأ فرد الأمن ورديته ويسلّمها من تطبيق الأمن.", "Officers start and hand over their shifts in the security app.")}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={q.data ?? []} initialSort={{ key: "startedAt", dir: -1 }} empty={{ title: t("لا توجد ورديات مسجلة", "No shifts recorded") }} columns={[
          { key: "security", header: t("فرد الأمن", "Officer"), value: r => r.security?.fullName, render: r => <Link className="cell-main hover:text-gold-ink" href={`/security/staff/${r.securityId}`}>{r.security?.fullName}</Link> },
          { key: "startedAt", header: t("بدأت", "Started"), render: r => fmtDateTime(r.startedAt, ar) }, { key: "endedAt", header: t("انتهت", "Ended"), render: r => r.endedAt ? fmtDateTime(r.endedAt, ar) : <Badge tone="ok">{t("جارية", "In progress")}</Badge> },
          { key: "hours", header: t("الساعات", "Hours"), num: true, value: hours, render: r => fmtNumber(hours(r), ar, 1) }, { key: "handoverToName", header: t("سُلّمت إلى", "Handed over to"), render: r => r.handoverToName ?? "—" },
          { key: "handoverNotes", header: t("ملاحظات التسليم", "Handover notes"), render: r => <span className="line-clamp-2">{r.handoverNotes ?? "—"}</span> },
        ]} />
      )}
    </Panel>
  );
}

function Patrols() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const patrols = useQuery({ queryKey: ["security", "patrols"], queryFn: () => api.get<Row[]>("/security/patrols") });
  const checkpoints = useQuery({ queryKey: ["security", "checkpoints"], queryFn: () => api.get<Row[]>("/security/patrol/checkpoints") });
  const { busy, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ code: "", name: "", area: "", description: "" });
  const [tried, setTried] = useState(false);
  const save = async () => {
    setTried(true);
    if (!f.code.trim() || !f.name.trim() || !f.area.trim()) return;
    if (await run(() => api.post("/security/patrol/checkpoints", { code: f.code.trim(), name: f.name.trim(), area: f.area.trim(), ...(f.description.trim() ? { description: f.description.trim() } : {}) }), t("تمت إضافة نقطة التفتيش", "Checkpoint added"))) { setAdding(false); setF({ code: "", name: "", area: "", description: "" }); setTried(false); await qc.invalidateQueries({ queryKey: ["security"] }); }
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
      <Panel flush title={t("الدوريات", "Patrols")}>
        {patrols.isLoading ? <Loading /> : patrols.isError ? <ErrorState error={patrols.error} retry={() => patrols.refetch()} /> : (
          <DataTable rows={patrols.data ?? []} initialSort={{ key: "startedAt", dir: -1 }} empty={{ title: t("لا توجد دوريات مسجلة", "No patrols recorded"), body: t("تُسجَّل الدوريات من تطبيق الأمن عند المرور على نقاط التفتيش.", "Patrols are recorded in the security app as officers pass checkpoints.") }} columns={[
            { key: "security", header: t("فرد الأمن", "Officer"), value: r => r.security?.fullName, render: r => <span className="cell-main">{r.security?.fullName}</span> },
            { key: "startedAt", header: t("بدأت", "Started"), render: r => fmtDateTime(r.startedAt, ar) }, { key: "endedAt", header: t("انتهت", "Ended"), render: r => fmtDateTime(r.endedAt, ar) },
            { key: "visits", header: t("النقاط", "Checkpoints"), num: true, value: r => r.visits?.length ?? 0, render: r => <span title={(r.visits ?? []).map((x: Row) => x.checkpoint?.name).join("، ")}>{r.visits?.length ?? 0}</span> },
            { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          ]} />
        )}
      </Panel>
      <Panel flush title={t("نقاط التفتيش", "Checkpoints")} actions={<button className="btn btn-sm" onClick={() => setAdding(true)}><MapPin aria-hidden />{t("إضافة نقطة", "Add checkpoint")}</button>}>
        {checkpoints.isLoading ? <Loading /> : checkpoints.isError ? <ErrorState error={checkpoints.error} retry={() => checkpoints.refetch()} /> : (
          <DataTable rows={checkpoints.data ?? []} empty={{ title: t("لا توجد نقاط تفتيش", "No checkpoints"), body: t("أضف نقاط التفتيش التي يمر عليها فرد الأمن أثناء الدورية.", "Add the checkpoints officers pass on patrol.") }} columns={[
            { key: "code", header: t("الكود", "Code"), render: r => <b className="num">{r.code}</b> }, { key: "name", header: t("الاسم", "Name"), render: r => <span><span className="cell-main">{r.name}</span>{r.description && <span className="cell-sub">{r.description}</span>}</span> }, { key: "area", header: t("المنطقة", "Area") },
          ]} />
        )}
      </Panel>
      {adding && <Modal title={t("إضافة نقطة تفتيش", "Add checkpoint")} onClose={() => setAdding(false)} footer={<><button className="btn" onClick={() => setAdding(false)}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={save}>{t("إضافة", "Add")}</button></>}>
        <div className="form-grid">
          <Field label={t("الكود", "Code")} required invalid={tried && !f.code.trim()} hint={t("يُطبع على ملصق النقطة، مثل GATE-1", "Printed on the checkpoint tag, e.g. GATE-1")}><input value={f.code} maxLength={40} onChange={e => setF({ ...f, code: e.target.value })} /></Field>
          <Field label={t("الاسم", "Name")} required invalid={tried && !f.name.trim()}><input value={f.name} maxLength={120} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
          <Field label={t("المنطقة", "Area")} required invalid={tried && !f.area.trim()}><input value={f.area} maxLength={120} onChange={e => setF({ ...f, area: e.target.value })} /></Field>
          <Field label={t("الوصف", "Description")}><input value={f.description} maxLength={500} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        </div>
      </Modal>}
    </div>
  );
}

function Parcels() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["security", "parcels"], queryFn: () => api.get<Row[]>("/security/parcels") });
  const owners = useControl("owners");
  const { busy, run } = useAction();
  const [status, setStatus] = useState("all");
  const [receive, setReceive] = useState(false);
  const [collect, setCollect] = useState<Row | null>(null);
  const [f, setF] = useState({ ownerId: "", description: "", by: "" });
  const [tried, setTried] = useState(false);
  const rows = (q.data ?? []).filter(p => status === "all" || p.status === status);
  const statuses = [...new Set((q.data ?? []).map(p => p.status))];
  const close = () => { setReceive(false); setCollect(null); setF({ ownerId: "", description: "", by: "" }); setTried(false); };
  const saveReceive = async () => { setTried(true); if (!f.ownerId || !f.description.trim()) return; if (await run(() => api.post("/security/parcels", { ownerId: f.ownerId, description: f.description.trim() }), t("تم تسجيل استلام الطرد", "Parcel logged"))) { close(); await qc.invalidateQueries({ queryKey: ["security"] }); } };
  const saveCollect = async () => { setTried(true); if (!f.by.trim() || !collect) return; if (await run(() => api.patch(`/security/parcels/${collect.id}/collect`, { collectedByName: f.by.trim() }), t("تم تسليم الطرد", "Parcel handed over"))) { close(); await qc.invalidateQueries({ queryKey: ["security"] }); } };
  return (
    <Panel flush title={t("الطرود في البوابة", "Parcels at the gate")} actions={<div className="flex items-center gap-2">
      {statuses.length > 1 && <Chips value={status} onChange={setStatus} items={[{ key: "all", label: t("الكل", "All") }, ...statuses.map(s => ({ key: s, label: codeLabel(s, ar) }))]} />}
      <button className="btn btn-sm btn-primary" onClick={() => setReceive(true)}><Package aria-hidden />{t("استلام طرد", "Log parcel")}</button>
    </div>}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={rows} initialSort={{ key: "receivedAt", dir: -1 }} empty={{ title: t("لا توجد طرود", "No parcels") }} columns={[
          { key: "description", header: t("الطرد", "Parcel"), render: p => <span className="flex items-center gap-3">{mediaSrc(p.photoUrl) && <img src={mediaSrc(p.photoUrl)!} alt="" className="w-9 h-9 rounded object-cover border border-line" />}<span className="cell-main">{p.description}</span></span> },
          { key: "owner", header: t("المالك", "Owner"), value: p => p.owner?.fullName, render: p => <Link className="hover:text-gold-ink" href={`/owners/${p.ownerId}`}>{p.owner?.fullName}</Link> },
          { key: "receivedAt", header: t("استُلم", "Received"), render: p => fmtDateTime(p.receivedAt, ar) },
          { key: "collectedAt", header: t("سُلّم", "Collected"), render: p => p.collectedAt ? <span>{fmtDateTime(p.collectedAt, ar)}<span className="cell-sub">{p.collectedByName}</span></span> : "—" },
          { key: "status", header: t("الحالة", "Status"), render: p => <Status code={p.status} /> },
          { key: "act", header: "", sortable: false, render: p => !p.collectedAt ? <button className="btn btn-sm" onClick={() => setCollect(p)}>{t("تسليم", "Hand over")}</button> : null },
        ]} />
      )}
      {receive && <Modal title={t("تسجيل استلام طرد", "Log a parcel")} onClose={close} footer={<><button className="btn" onClick={close}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={saveReceive}>{t("تسجيل", "Log parcel")}</button></>}>
        <div className="form-grid">
          <Field label={t("المالك", "Owner")} required wide invalid={tried && !f.ownerId}><select value={f.ownerId} onChange={e => setF({ ...f, ownerId: e.target.value })}><option value="">{t("اختيار مالك", "Choose an owner")}</option>{(owners.data?.rows ?? []).map(o => <option key={o.id} value={o.id}>{o.fullName}{o.unitNumbers ? ` — ${o.unitNumbers}` : ""}</option>)}</select></Field>
          <Field label={t("وصف الطرد", "Description")} required wide invalid={tried && !f.description.trim()}><textarea rows={2} maxLength={500} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
        </div>
      </Modal>}
      {collect && <Modal title={t("تسليم الطرد", "Hand over parcel")} onClose={close} footer={<><button className="btn" onClick={close}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={saveCollect}>{t("تأكيد التسليم", "Confirm hand-over")}</button></>}>
        <div className="form-grid">
          <p className="wide subtle">{collect.description} — {collect.owner?.fullName}</p>
          <Field label={t("اسم المستلم", "Collected by")} required wide invalid={tried && !f.by.trim()}><input value={f.by} maxLength={200} onChange={e => setF({ ...f, by: e.target.value })} /></Field>
        </div>
      </Modal>}
    </Panel>
  );
}
