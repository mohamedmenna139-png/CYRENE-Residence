"use client";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Inbox, Paperclip, PenSquare, Reply, Search, Send, X } from "lucide-react";
import { api, type UploadedMedia } from "@/lib/api/client";
import { codeLabel, cx, fmtDateTime, fmtRelative, mediaSrc, useT } from "@/lib/ui";
import { matches } from "@/components/ui/DataTable";
import { Empty, ErrorState, Field, Loading, Modal, PageHeader, Seg, useAction } from "@/components/ui/kit";

type Person = { id: string; email: string; role: string; owner?: { fullName: string } | null; worker?: { fullName: string } | null };
type Mail = { id: string; sender: Person; recipient: Person; senderId: string; recipientId: string; subject: string; body: string; createdAt: string; readAt: string | null; attachments: { mediaAsset: { id: string; originalName: string; mimeType: string; sizeBytes: number } }[] };
const nameOf = (p: Person) => p.owner?.fullName || p.worker?.fullName || p.email;

export default function MessagesPage() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get<{ id: string }>("/auth/me") });
  const q = useQuery({ queryKey: ["management", "messages"], queryFn: () => api.get<Mail[]>("/management/messages"), refetchInterval: 30_000 });
  const [box, setBox] = useState<"inbox" | "sent">("inbox");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [compose, setCompose] = useState<null | { to?: string; subject?: string }>(null);
  const myId = me.data?.id;
  const list = useMemo(() => (q.data ?? []).filter(m => (box === "inbox" ? m.recipientId === myId : m.senderId === myId) && matches({ ...m, who: nameOf(box === "inbox" ? m.sender : m.recipient) }, search, ["subject", "body", "who"])), [q.data, box, myId, search]);
  const open = list.find(m => m.id === openId) ?? null;
  const unread = (q.data ?? []).filter(m => m.recipientId === myId && !m.readAt).length;
  useEffect(() => {
    if (open && open.recipientId === myId && !open.readAt) api.patch(`/management/messages/${open.id}/read`).then(() => qc.invalidateQueries({ queryKey: ["management"] })).catch(() => undefined);
  }, [open, myId, qc]);
  return (
    <>
      <PageHeader title={t("الرسائل", "Messages")} description={t("مراسلات الإدارة مع الملاك والعاملين والأمن.", "Correspondence between management and owners, workers and security.")}
        actions={<button className="btn btn-primary" onClick={() => setCompose({})}><PenSquare aria-hidden />{t("رسالة جديدة", "New message")}</button>} />
      <div className="panel grid lg:grid-cols-[360px_1fr] min-h-[560px] overflow-hidden">
        <aside className="border-b lg:border-b-0 lg:border-e border-line flex flex-col min-h-0">
          <div className="p-3 flex flex-col gap-2 border-b border-line">
            <Seg label={t("الصندوق", "Mailbox")} value={box} onChange={v => { setBox(v); setOpenId(null); }} options={[{ key: "inbox", label: unread ? t(`الوارد (${unread})`, `Inbox (${unread})`) : t("الوارد", "Inbox") }, { key: "sent", label: t("المرسل", "Sent") }]} />
            <div className="search-box w-full"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("بحث في الرسائل", "Search messages")} aria-label={t("بحث في الرسائل", "Search messages")} /></div>
          </div>
          <div className="overflow-y-auto flex-1">
            {q.isLoading || me.isLoading ? <Loading rows={6} /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : !list.length ? <Empty icon={Inbox} title={box === "inbox" ? t("لا توجد رسائل واردة", "No incoming messages") : t("لم تُرسل رسائل بعد", "No sent messages yet")} /> : (
              <ul>{list.map(m => {
                const who = box === "inbox" ? m.sender : m.recipient, fresh = box === "inbox" && !m.readAt;
                return (
                  <li key={m.id}><button onClick={() => setOpenId(m.id)} className={cx("w-full text-start px-4 py-3 border-b border-line hover:bg-surface-2", openId === m.id && "bg-surface-2")}>
                    <div className="flex items-center justify-between gap-2"><span className={cx("truncate text-[13.5px]", fresh && "font-bold")}>{fresh && <i className="legend-dot me-1.5" style={{ background: "rgb(var(--gold))" }} />}{nameOf(who)}</span><span className="subtle text-[11.5px] shrink-0">{fmtRelative(m.createdAt, ar)}</span></div>
                    <div className={cx("truncate text-[13px]", fresh ? "font-semibold" : "")}>{m.subject}</div>
                    <div className="truncate text-[12.5px] subtle">{m.attachments.length > 0 && <Paperclip size={12} className="inline me-1" aria-hidden />}{m.body}</div>
                  </button></li>
                );
              })}</ul>
            )}
          </div>
        </aside>
        <section className="min-w-0 p-6">
          {!open ? <Empty icon={Inbox} title={t("اختيار رسالة لقراءتها", "Choose a message to read")} /> : (
            <article className="flex flex-col gap-4 max-w-[760px]">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                <div className="min-w-0"><h2 className="text-[19px] font-semibold">{open.subject}</h2>
                  <p className="subtle text-[13px] mt-1">{t("من ", "From ")}<b className="text-ink font-medium">{nameOf(open.sender)}</b> ({codeLabel(open.sender.role, ar)}) {t("إلى ", "to ")}<b className="text-ink font-medium">{nameOf(open.recipient)}</b></p>
                  <p className="subtle text-[12.5px]">{fmtDateTime(open.createdAt, ar)}{open.readAt && box === "sent" ? ` · ${t("قُرئت ", "Read ")}${fmtDateTime(open.readAt, ar)}` : ""}</p>
                </div>
                {box === "inbox" && <button className="btn btn-sm" onClick={() => setCompose({ to: open.senderId, subject: open.subject.startsWith("Re:") || open.subject.startsWith("رد:") ? open.subject : `${t("رد: ", "Re: ")}${open.subject}` })}><Reply aria-hidden />{t("رد", "Reply")}</button>}
              </header>
              <p className="whitespace-pre-wrap leading-7 text-[14.5px]">{open.body}</p>
              {open.attachments.length > 0 && <ul className="flex flex-wrap gap-2">{open.attachments.map(a => <li key={a.mediaAsset.id}><a className="btn btn-sm" href={mediaSrc(`/media/${a.mediaAsset.id}`)!} target="_blank" rel="noreferrer"><Paperclip aria-hidden />{a.mediaAsset.originalName}</a></li>)}</ul>}
            </article>
          )}
        </section>
      </div>
      {compose && <Compose to={compose.to} subject={compose.subject} myId={myId} onClose={() => setCompose(null)} />}
    </>
  );
}

function Compose({ to, subject: initialSubject, myId, onClose }: { to?: string; subject?: string; myId?: string; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const directory = useQuery({ queryKey: ["management", "directory"], queryFn: () => api.get<Person[]>("/management/directory") });
  const { busy, run } = useAction();
  const [f, setF] = useState({ recipientId: to ?? "", subject: initialSubject ?? "", body: "" });
  const [files, setFiles] = useState<UploadedMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [tried, setTried] = useState(false);
  const people = (directory.data ?? []).filter(p => p.id !== myId);
  const roles = ["OWNER", "WORKER", "SECURITY", "ADMIN", "FAMILY"].filter(r => people.some(p => p.role === r));
  const attach = async (list: FileList | null) => {
    if (!list) return;
    setUploadError(""); setUploading(true);
    try { for (const file of Array.from(list).slice(0, 8 - files.length)) { const m = await api.upload(file); setFiles(x => [...x, m]); } }
    catch (e) { setUploadError(e instanceof Error ? e.message : String(e)); }
    finally { setUploading(false); }
  };
  const send = async () => {
    setTried(true);
    if (!f.recipientId || !f.subject.trim() || !f.body.trim()) return;
    if (await run(() => api.post("/management/messages", { recipientId: f.recipientId, subject: f.subject.trim(), body: f.body.trim(), ...(files.length ? { attachmentIds: files.map(x => x.id) } : {}) }), t("أُرسلت الرسالة", "Message sent"))) { await qc.invalidateQueries({ queryKey: ["management"] }); onClose(); }
  };
  return (
    <Modal wide title={t("رسالة جديدة", "New message")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={busy || uploading} onClick={send}><Send aria-hidden />{t("إرسال", "Send")}</button></>}>
      <div className="form-grid">
        <Field label={t("إلى", "To")} required wide invalid={tried && !f.recipientId}>
          <select value={f.recipientId} onChange={e => setF({ ...f, recipientId: e.target.value })}>
            <option value="">{directory.isLoading ? t("جاري التحميل…", "Loading…") : t("اختيار مستلم", "Choose a recipient")}</option>
            {roles.map(r => <optgroup key={r} label={codeLabel(r, ar)}>{people.filter(p => p.role === r).map(p => <option key={p.id} value={p.id}>{nameOf(p)}{nameOf(p) !== p.email ? ` — ${p.email}` : ""}</option>)}</optgroup>)}
          </select>
        </Field>
        <Field label={t("الموضوع", "Subject")} required wide invalid={tried && !f.subject.trim()}><input value={f.subject} maxLength={150} onChange={e => setF({ ...f, subject: e.target.value })} /></Field>
        <Field label={t("الرسالة", "Message")} required wide invalid={tried && !f.body.trim()}><textarea rows={7} maxLength={4000} value={f.body} onChange={e => setF({ ...f, body: e.target.value })} /></Field>
        <div className="wide flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className={cx("btn btn-sm", (uploading || files.length >= 8) && "opacity-50 pointer-events-none")}><Paperclip aria-hidden />{uploading ? t("جاري الرفع…", "Uploading…") : t("إرفاق ملف", "Attach file")}<input type="file" className="sr-only" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => { attach(e.target.files); e.target.value = ""; }} /></label>
            <span className="subtle text-[12px]">{t("صور أو PDF، حتى 10 ميجابايت للملف و8 ملفات.", "Images or PDF, up to 10 MB each and 8 files.")}</span>
          </div>
          {uploadError && <p className="text-bad text-[13px]" role="alert">{uploadError}</p>}
          {files.length > 0 && <ul className="flex flex-wrap gap-2">{files.map(x => <li key={x.id} className="chip">{x.originalName}<button className="icon-btn" onClick={() => setFiles(fs => fs.filter(y => y.id !== x.id))} aria-label={t("إزالة", "Remove")}><X aria-hidden /></button></li>)}</ul>}
        </div>
      </div>
    </Modal>
  );
}
