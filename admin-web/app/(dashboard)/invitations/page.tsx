"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Pencil, Plus, QrCode, Search } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { useQueryFlag } from "@/hooks/useQueryFlag";
import { codeLabel, fmtDateTime, fmtNumber, toLocalInput, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Alert, Chips, DL, Drawer, ErrorState, Field, Loading, Modal, PageHeader, Panel, Status, useAction, useFeedback } from "@/components/ui/kit";
import { RecordDrawer } from "@/components/data/RecordDrawer";
import { ExportButtons } from "@/components/data/ImportExport";
import { InviteQr, QrActions } from "@/components/data/QrCode";

const cairo = (d: string | Date, len: number) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }).slice(0, len);

export default function InvitationsPage() {
  const { t, ar } = useT();
  const q = useControl("invitations", { refetch: 30_000 });
  const [newFlag, setNewFlag] = useQueryFlag("new");
  const [ownerFlag] = useQueryFlag("owner");
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState<Row | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  useEffect(() => { if (newFlag) setCreating(true); }, [newFlag]);
  const rows = q.data?.rows ?? [];
  const now = new Date();
  const dated = rows.filter(r => r.createdAt);
  const count = (len: number) => dated.filter(r => cairo(r.createdAt, len) === cairo(now, len)).length;
  const visible = rows.filter(r => (status === "all" || r.status === status) && matches(r, search, ["guestName", "ownerName", "ownerPhone", "unitNumbers", "plateNumber", "guestPhone"]));
  const statuses = ["PENDING", "USED", "EXPIRED", "CANCELLED"].filter(s => rows.some(r => r.status === s));
  return (
    <>
      <PageHeader title={t("دعوات QR", "QR invitations")} description={t("الدعوات التي يصدرها الملاك أو الإدارة. كل دعوة تُستخدم مرة واحدة داخل فترة صلاحيتها، ويمسحها الأمن عند البوابة.", "Invitations issued by owners or management. Each one works once within its validity window and is scanned by security at the gate.")}
        actions={<>
          <Link className="btn" href="/security">{t("مركز الأمن", "Security centre")}</Link>
          <ExportButtons title={t("دعوات QR", "QR invitations")} file="cyrene-qr-invitations" rows={visible} columns={[
            { header: t("الزائر", "Guest"), value: r => r.guestName }, { header: t("المالك", "Owner"), value: r => r.ownerName }, { header: t("الوحدات", "Units"), value: r => r.unitNumbers },
            { header: t("أُصدرت", "Issued"), value: r => (r.createdAt ? fmtDateTime(r.createdAt, ar) : t("غير مسجل", "Not recorded")) }, { header: t("صالحة من", "Valid from"), value: r => fmtDateTime(r.validFrom, ar) },
            { header: t("صالحة حتى", "Valid until"), value: r => fmtDateTime(r.validTo, ar) }, { header: t("الأفراد", "People"), value: r => r.maxGuests }, { header: t("الحالة", "Status"), value: r => codeLabel(r.status, ar) },
            { header: t("الدخول", "Entered"), value: r => fmtDateTime(r.enteredAt, ar) }, { header: t("الخروج", "Exited"), value: r => fmtDateTime(r.exitedAt, ar) }]} />
          <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus aria-hidden />{t("دعوة جديدة", "New invitation")}</button>
        </>} />
      <div className="ledger mb-2" style={{ "--cols": 5 } as React.CSSProperties}>
        <div><span className="caption">{t("صدرت اليوم", "Issued today")}</span><span className="figure">{fmtNumber(count(10), ar)}</span></div>
        <div><span className="caption">{t("صدرت هذا الشهر", "Issued this month")}</span><span className="figure">{fmtNumber(count(7), ar)}</span></div>
        <div><span className="caption">{t("صدرت هذا العام", "Issued this year")}</span><span className="figure">{fmtNumber(count(4), ar)}</span></div>
        <div><span className="caption">{t("صالحة الآن", "Valid now")}</span><span className="figure">{fmtNumber(rows.filter(r => r.status === "PENDING" && new Date(r.validFrom) <= now && new Date(r.validTo) >= now).length, ar)}</span></div>
        <div><span className="caption">{t("استُخدمت", "Used")}</span><span className="figure">{fmtNumber(rows.filter(r => r.status === "USED").length, ar)}</span></div>
      </div>
      {rows.length > dated.length && <p className="subtle text-[12.5px] mb-4">{t(`${rows.length - dated.length} دعوة قديمة بلا تاريخ إصدار مسجل، فلا تدخل في عدّ اليوم أو الشهر أو العام.`, `${rows.length - dated.length} older invitations have no recorded issue date, so they aren't counted by day, month or year.`)}</p>}
      <div className="flex flex-wrap items-center gap-3 mb-4 mt-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الزائر أو المالك أو الوحدة", "Guest, owner or unit")} aria-label={t("بحث في الدعوات", "Search invitations")} /></div>
        <Chips value={status} onChange={setStatus} items={[{ key: "all", label: t("الكل", "All"), count: rows.length }, ...statuses.map(s => ({ key: s, label: codeLabel(s, ar), count: rows.filter(r => r.status === s).length }))]} />
      </div>
      <Panel flush>
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
          <DataTable rows={visible} onRowClick={setOpen} initialSort={{ key: "validFrom", dir: -1 }} empty={{ title: rows.length ? t("لا توجد دعوات مطابقة", "No invitations match") : t("لا توجد دعوات بعد", "No invitations yet") }} columns={[
            { key: "guestName", header: t("الزائر", "Guest"), render: r => <span><span className="cell-main">{r.guestName}</span><span className="cell-sub">{t(`${r.maxGuests} فرد`, `${r.maxGuests} people`)}</span></span> },
            { key: "ownerName", header: t("المالك", "Owner"), render: r => <span><Link className="hover:text-gold-ink" href={`/owners/${r.ownerId}`} onClick={e => e.stopPropagation()}>{r.ownerName}</Link><span className="cell-sub">{r.unitNumbers}</span></span> },
            { key: "createdAt", header: t("أُصدرت", "Issued"), render: r => r.createdAt ? fmtDateTime(r.createdAt, ar) : <span className="subtle">{t("غير مسجل", "Not recorded")}</span> },
            { key: "validTo", header: t("صالحة حتى", "Valid until"), render: r => fmtDateTime(r.validTo, ar) }, { key: "enteredAt", header: t("الدخول", "Entered"), render: r => fmtDateTime(r.enteredAt, ar) },
            { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
          ]} />
        )}
      </Panel>
      {open && <InviteDrawer invite={rows.find(r => r.id === open.id) ?? open} onClose={() => setOpen(null)} />}
      {creating && <CreateInvite ownerId={ownerFlag ?? ""} onClose={() => { setCreating(false); setNewFlag(null); }} />}
    </>
  );
}

function InviteDrawer({ invite: r, onClose }: { invite: Row; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const [edit, setEdit] = useState(false);
  const cancel = async () => {
    if (!await confirm({ title: t("إلغاء الدعوة؟", "Cancel this invitation?"), body: t("لن يتمكن الزائر من الدخول بهذا الرمز.", "The guest will no longer be able to enter with this code."), confirm: t("إلغاء الدعوة", "Cancel invitation"), danger: true })) return;
    if (await run(() => api.patch(`/control/invitations/${r.id}/cancel`), t("أُلغيت الدعوة", "Invitation cancelled"))) await qc.invalidateQueries();
  };
  return (
    <Drawer title={r.guestName} subtitle={t("دعوة من ", "Invited by ") + r.ownerName} onClose={onClose}
      footer={<><button className="btn" onClick={() => setEdit(true)}><Pencil aria-hidden />{t("ملاحظات البوابة", "Gate notes")}</button>{r.status === "PENDING" && <button className="btn btn-danger" disabled={busy} onClick={cancel}><Ban aria-hidden />{t("إلغاء الدعوة", "Cancel invitation")}</button>}</>}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-3">
          {r.status === "PENDING" ? <span className="qr-frame"><InviteQr id={r.id} /></span> : <div className="w-[220px] h-[220px] rounded-lg border border-dashed border-line grid place-items-center subtle text-center p-4"><span><QrCode className="mx-auto mb-2" aria-hidden />{t("الرمز غير صالح للدخول: ", "Code can't be used to enter: ")}{codeLabel(r.status, ar)}</span></div>}
          <Status code={r.status} />
          {r.status === "PENDING" && <QrActions id={r.id} guest={r.guestName} owner={r.ownerName} validTo={fmtDateTime(r.validTo, ar)} />}
        </div>
        <DL items={[
          [t("المالك", "Owner"), <Link key="o" className="hover:text-gold-ink" href={`/owners/${r.ownerId}`}>{r.ownerName}</Link>], [t("هاتف المالك", "Owner phone"), r.ownerPhone ? <span dir="ltr">{r.ownerPhone}</span> : null], [t("الوحدات", "Units"), r.unitNumbers],
          [t("عدد الأفراد", "People"), r.maxGuests], [t("أُصدرت", "Issued"), r.createdAt ? fmtDateTime(r.createdAt, ar) : null], [t("صالحة من", "Valid from"), fmtDateTime(r.validFrom, ar)], [t("صالحة حتى", "Valid until"), fmtDateTime(r.validTo, ar)],
          [t("هاتف الزائر", "Guest phone"), r.guestPhone ? <span dir="ltr">{r.guestPhone}</span> : null], [t("سبب الزيارة", "Purpose"), r.purpose],
          [t("الدخول", "Entered"), r.enteredAt ? fmtDateTime(r.enteredAt, ar) : null], [t("الخروج", "Exited"), r.exitedAt ? fmtDateTime(r.exitedAt, ar) : null], [t("اللوحة", "Plate"), r.plateNumber], [t("ملاحظات البوابة", "Gate notes"), r.notes],
        ]} />
      </div>
      {edit && <RecordDrawer kind="invitations" row={r} title={t("ملاحظات البوابة", "Gate notes")} onClose={() => setEdit(false)} />}
    </Drawer>
  );
}

function CreateInvite({ ownerId, onClose }: { ownerId: string; onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const owners = useControl("owners");
  const { busy, run } = useAction();
  const start = new Date(Math.ceil(Date.now() / 900000) * 900000);
  const [f, setF] = useState({ ownerId, guestName: "", maxGuests: "1", validFrom: toLocalInput(start), validTo: toLocalInput(new Date(+start + 6 * 3600000)) });
  const [tried, setTried] = useState(false);
  const guests = Number(f.maxGuests);
  const errors = {
    ownerId: !f.ownerId, guestName: !f.guestName.trim(), maxGuests: !Number.isInteger(guests) || guests < 1 || guests > 50,
    validTo: !f.validFrom || !f.validTo || f.validTo <= f.validFrom || new Date(f.validTo) <= new Date(),
  };
  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    if (await run(() => api.post("/security/qr-invites", { ownerId: f.ownerId, guestName: f.guestName.trim(), maxGuests: guests, validFrom: new Date(f.validFrom).toISOString(), validTo: new Date(f.validTo).toISOString() }), t("صدرت الدعوة", "Invitation issued"))) { await qc.invalidateQueries(); onClose(); }
  };
  const active = (owners.data?.rows ?? []).filter(o => o.accountStatus === "ACTIVE");
  return (
    <Modal title={t("دعوة جديدة نيابة عن مالك", "New invitation on an owner's behalf")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy} onClick={save}><QrCode aria-hidden />{t("إصدار الدعوة", "Issue invitation")}</button></>}>
      <div className="form-grid">
        <Field label={t("المالك صاحب الدعوة", "Inviting owner")} required wide invalid={tried && errors.ownerId}>
          <select value={f.ownerId} onChange={e => setF({ ...f, ownerId: e.target.value })}><option value="">{t("اختيار مالك", "Choose an owner")}</option>{active.map(o => <option key={o.id} value={o.id}>{o.fullName}{o.unitNumbers ? ` — ${o.unitNumbers}` : ""}</option>)}</select>
        </Field>
        <Field label={t("اسم الزائر", "Guest name")} required invalid={tried && errors.guestName}><input value={f.guestName} maxLength={120} onChange={e => setF({ ...f, guestName: e.target.value })} /></Field>
        <Field label={t("عدد الأفراد", "Number of people")} required invalid={tried && errors.maxGuests} hint={t("من 1 إلى 50", "1 to 50")}><input type="number" min={1} max={50} value={f.maxGuests} onChange={e => setF({ ...f, maxGuests: e.target.value })} /></Field>
        <Field label={t("صالحة من", "Valid from")} required><input type="datetime-local" value={f.validFrom} onChange={e => setF({ ...f, validFrom: e.target.value })} /></Field>
        <Field label={t("صالحة حتى", "Valid until")} required invalid={tried && errors.validTo} hint={tried && errors.validTo ? t("يجب أن تكون بعد البداية وفي المستقبل", "Must be after the start and in the future") : undefined}><input type="datetime-local" value={f.validTo} onChange={e => setF({ ...f, validTo: e.target.value })} /></Field>
        <div className="wide"><Alert tone="info">{t("تُسجَّل الدعوة باسم المالك، ويستخدم الزائر الرمز مرة واحدة فقط.", "The invitation is recorded under the owner, and the guest can use the code once.")}</Alert></div>
      </div>
    </Modal>
  );
}
