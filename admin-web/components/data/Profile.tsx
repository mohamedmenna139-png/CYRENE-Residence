"use client";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, KeyRound, ShieldOff, ShieldCheck, FileText } from "lucide-react";
import { api } from "@/lib/api/client";
import { errorText, fmtDate, fmtDateTime, isImage, mediaSrc, useT } from "@/lib/ui";
import { Alert, Avatar, DL, Empty, Field, Modal, Panel, Status, useAction, useFeedback } from "@/components/ui/kit";

export type ProfileKind = "owners" | "workers" | "security-staff";
export type Account = { id: string; email: string; phone: string | null; status: string; role: string; mustChangePassword: boolean; createdAt: string; lastSignIn: string | null };

export function PhotoAvatar({ kind, id, name, url }: { kind: ProfileKind; id: string; name: string; url?: string | null }) {
  const { t } = useT();
  const qc = useQueryClient();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  return (
    <div className="relative">
      <Avatar name={name} url={url} size={92} />
      <label className="absolute -bottom-1 end-0 grid place-items-center w-8 h-8 rounded-full bg-surface border border-line shadow cursor-pointer hover:border-gold no-print" title={t("تغيير الصورة الشخصية", "Change profile photo")}>
        <Camera size={15} aria-hidden />
        <span className="sr-only">{t("تغيير الصورة الشخصية", "Change profile photo")}</span>
        <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
          setBusy(true);
          try { const m = await api.upload(f); await api.patch(`/admin/profiles/${kind}/${id}/photo`, { url: m.url }); await qc.invalidateQueries(); toast(t("تم تحديث الصورة", "Photo updated")); }
          catch (err) { toast(errorText(err), true); } finally { setBusy(false); }
        }} />
      </label>
    </div>
  );
}

/** Account state, suspension and temporary-password reset through the existing auth rules. */
export function AccountPanel({ kind, id, account }: { kind: ProfileKind; id: string; account: Account }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const [reset, setReset] = useState(false);
  const suspended = account.status === "SUSPENDED";
  const toggle = async () => {
    const ok = await confirm(suspended
      ? { title: t("إعادة تفعيل الحساب؟", "Reactivate this account?"), body: t("سيتمكن صاحب الحساب من تسجيل الدخول مرة أخرى.", "The person will be able to sign in again."), confirm: t("إعادة التفعيل", "Reactivate") }
      : { title: t("إيقاف الحساب؟", "Suspend this account?"), body: t("سيُسجَّل خروجه من كل الأجهزة فورًا ولن يتمكن من الدخول حتى إعادة التفعيل. لا تُحذف أي بيانات.", "They are signed out everywhere at once and can't sign in until reactivated. No records are deleted."), confirm: t("إيقاف الحساب", "Suspend account"), danger: true });
    if (ok) await run(async () => { await api.patch(`/admin/accounts/${kind}/${id}/status`, { status: suspended ? "ACTIVE" : "SUSPENDED" }); await qc.invalidateQueries(); }, suspended ? t("تمت إعادة تفعيل الحساب", "Account reactivated") : t("تم إيقاف الحساب", "Account suspended"));
  };
  return (
    <Panel title={t("الحساب وتسجيل الدخول", "Account and sign-in")} actions={<>
      <button className="btn" onClick={() => setReset(true)}><KeyRound aria-hidden />{t("إعادة تعيين كلمة المرور", "Reset password")}</button>
      <button className={suspended ? "btn btn-ok" : "btn btn-danger"} disabled={busy} onClick={toggle}>{suspended ? <ShieldCheck aria-hidden /> : <ShieldOff aria-hidden />}{suspended ? t("إعادة التفعيل", "Reactivate") : t("إيقاف الحساب", "Suspend")}</button>
    </>}>
      <DL items={[
        [t("بريد الدخول", "Sign-in email"), <span dir="ltr">{account.email}</span>],
        [t("هاتف الحساب", "Account phone"), account.phone ? <span dir="ltr">{account.phone}</span> : null],
        [t("حالة الحساب", "Account status"), <Status code={account.status} />],
        [t("كلمة المرور", "Password"), account.mustChangePassword ? t("مؤقتة — يجب تغييرها عند الدخول", "Temporary — must be changed at sign-in") : t("تم تعيينها من صاحب الحساب", "Set by the account holder")],
        [t("آخر تسجيل دخول", "Last sign-in"), account.lastSignIn ? fmtDateTime(account.lastSignIn, ar) : t("لم يسجل الدخول بعد", "Has not signed in yet")],
        [t("تاريخ إنشاء الحساب", "Account created"), fmtDate(account.createdAt, ar)],
      ]} />
      {reset && <ResetPassword kind={kind} id={id} onClose={() => setReset(false)} />}
    </Panel>
  );
}

function ResetPassword({ kind, id, onClose }: { kind: ProfileKind; id: string; onClose: () => void }) {
  const { t } = useT();
  const { busy, run } = useAction();
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const strong = pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const generate = () => { const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"; const a = new Uint32Array(14); crypto.getRandomValues(a); const v = Array.from(a, x => c[x % c.length]).join("") + "7"; setPw(v); setAgain(v); };
  return (
    <Modal title={t("إعادة تعيين كلمة المرور", "Reset password")} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button>
      <button className="btn btn-primary" disabled={!strong || pw !== again || busy} onClick={() => run(async () => { await api.patch(`/control/${kind}/${id}/password`, { password: pw }); onClose(); }, t("تم تعيين كلمة مرور مؤقتة وإنهاء الجلسات السابقة", "Temporary password set and previous sessions ended"))}>{t("تعيين كلمة المرور", "Set password")}</button></>}>
      <div className="flex flex-col gap-3">
        <Alert tone="info">{t("ستكون كلمة المرور مؤقتة: يُطلب تغييرها عند أول دخول، وتُنهى كل الجلسات الحالية. سلّميها لصاحب الحساب بطريقة آمنة؛ لا تُحفظ أو تُعرض لاحقًا.", "The password is temporary: it must be changed at first sign-in and all current sessions end. Hand it over securely; it is not stored or shown again.")}</Alert>
        <Field label={t("كلمة المرور المؤقتة", "Temporary password")} hint={t("10 أحرف على الأقل وتتضمن حروفًا وأرقامًا", "At least 10 characters with letters and numbers")}><input type="text" dir="ltr" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /></Field>
        <Field label={t("تأكيد كلمة المرور", "Confirm password")} invalid={!!again && again !== pw}><input type="text" dir="ltr" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></Field>
        <button type="button" className="btn btn-sm self-start" onClick={generate}>{t("اقتراح كلمة مرور قوية", "Suggest a strong password")}</button>
      </div>
    </Modal>
  );
}

export type Doc = { label: string; url?: string | null; note?: string };
export function Documents({ docs, empty }: { docs: Doc[]; empty: string }) {
  const { t } = useT();
  const present = docs.filter(d => d.url);
  if (!present.length) return <Empty icon={FileText} title={empty}>{t("ارفع المستندات من تعديل البيانات.", "Upload documents from Edit details.")}</Empty>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {present.map((d, i) => {
        const src = mediaSrc(d.url)!;
        return (
          <a key={i} href={src} target="_blank" rel="noreferrer" className="panel overflow-hidden hover:border-gold/60">
            <div className="aspect-[4/3] bg-surface-2 grid place-items-center border-b border-line overflow-hidden">{isImage(d.url) ? <img src={src} alt={d.label} className="w-full h-full object-cover" /> : <FileText size={34} className="text-gold-ink" aria-hidden />}</div>
            <div className="p-3"><div className="font-medium text-[13.5px]">{d.label}</div>{d.note && <div className="text-[12px] subtle">{d.note}</div>}</div>
          </a>
        );
      })}
    </div>
  );
}

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return <Panel title={title} actions={actions} flush>{children}</Panel>;
}
