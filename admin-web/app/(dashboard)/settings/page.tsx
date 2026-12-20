"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, Search } from "lucide-react";
import { api } from "@/lib/api/client";
import { useLocale } from "@/lib/i18n/LocaleProvider";
import { useControl, type Row } from "@/hooks/useControl";
import { codeLabel, fmtDate, useT } from "@/lib/ui";
import { DataTable, matches } from "@/components/ui/DataTable";
import { Chips, DL, ErrorState, Field, Loading, PageHeader, Panel, Seg, Status, Tabs, useAction } from "@/components/ui/kit";

type Tab = "account" | "interface" | "accounts";

export default function SettingsPage() {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>("account");
  return (
    <>
      <PageHeader title={t("الإعدادات", "Settings")} description={t("حسابك، وتفضيلات العرض، وكل حسابات النظام وأدوارها.", "Your account, display preferences, and every account in the system with its role.")} />
      <Tabs value={tab} onChange={setTab} tabs={[{ key: "account", label: t("حسابي", "My account") }, { key: "interface", label: t("العرض", "Display") }, { key: "accounts", label: t("الحسابات والأدوار", "Accounts and roles") }]} />
      <div className="mt-5">{tab === "account" ? <MyAccount /> : tab === "interface" ? <Display /> : <Accounts />}</div>
    </>
  );
}

function MyAccount() {
  const { t, ar } = useT();
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get<Row>("/auth/me") });
  const { busy, run } = useAction();
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [tried, setTried] = useState(false);
  const strong = f.next.length >= 10 && /[A-Za-z]/.test(f.next) && /\d/.test(f.next);
  const errors = { current: !f.current, next: !strong || f.next === f.current, confirm: f.next !== f.confirm };
  const save = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    if (await run(() => api.post("/auth/change-password", { currentPassword: f.current, newPassword: f.next }), t("تم تغيير كلمة المرور. أُنهيت جلساتك الأخرى.", "Password changed. Your other sessions were signed out."))) { setF({ current: "", next: "", confirm: "" }); setTried(false); }
  };
  return (
    <div className="grid gap-5 lg:grid-cols-2 max-w-[1100px]">
      <Panel title={t("بيانات الحساب", "Account details")}>
        {me.isLoading ? <Loading rows={3} /> : me.isError ? <ErrorState error={me.error} /> : <DL cols={1} items={[[t("البريد الإلكتروني", "Email"), <span key="e" dir="ltr">{me.data?.email}</span>], [t("الدور", "Role"), codeLabel(me.data?.role, ar)], [t("الهاتف", "Phone"), me.data?.phone ? <span dir="ltr">{me.data.phone}</span> : null]]} />}
      </Panel>
      <Panel title={t("تغيير كلمة المرور", "Change password")} description={t("10 أحرف على الأقل، فيها حروف وأرقام.", "At least 10 characters, with letters and numbers.")}>
        <form className="form-grid" onSubmit={e => { e.preventDefault(); save(); }}>
          <Field label={t("كلمة المرور الحالية", "Current password")} required wide invalid={tried && errors.current}><input type="password" autoComplete="current-password" value={f.current} onChange={e => setF({ ...f, current: e.target.value })} /></Field>
          <Field label={t("كلمة المرور الجديدة", "New password")} required invalid={tried && errors.next} hint={tried && f.next && f.next === f.current ? t("يجب أن تختلف عن الحالية", "Must differ from the current one") : undefined}><input type="password" autoComplete="new-password" maxLength={72} value={f.next} onChange={e => setF({ ...f, next: e.target.value })} /></Field>
          <Field label={t("تأكيد كلمة المرور", "Confirm password")} required invalid={tried && errors.confirm} hint={tried && errors.confirm ? t("غير متطابقة", "Doesn't match") : undefined}><input type="password" autoComplete="new-password" maxLength={72} value={f.confirm} onChange={e => setF({ ...f, confirm: e.target.value })} /></Field>
          <div className="wide flex justify-end"><button className="btn btn-primary" disabled={busy}><KeyRound aria-hidden />{t("تغيير كلمة المرور", "Change password")}</button></div>
        </form>
      </Panel>
    </div>
  );
}

function Display() {
  const { t, locale } = useT();
  const { setLocale } = useLocale();
  const read = (k: string, d: string) => (typeof window === "undefined" ? d : localStorage.getItem(k) ?? d);
  const [theme, setTheme] = useState("light");
  const [nav, setNav] = useState("full");
  useEffect(() => { setNav(read("cyrene-nav", "full")); const el = document.documentElement; const sync = () => setTheme(el.dataset.cyreneTheme === "dark" ? "dark" : "light"); sync(); const mo = new MutationObserver(sync); mo.observe(el, { attributes: true, attributeFilter: ["data-cyrene-theme"] }); return () => mo.disconnect(); }, []);
  const apply = (key: string, value: string, attr?: string) => { localStorage.setItem(key, value); if (attr) document.documentElement.setAttribute(attr, value); };
  return (
    <Panel title={t("تفضيلات العرض", "Display preferences")} description={t("تُحفظ على هذا الجهاز فقط.", "Saved on this device only.")} className="max-w-[720px]">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><span>{t("اللغة", "Language")}</span><Seg label={t("اللغة", "Language")} value={locale} onChange={v => setLocale(v)} options={[{ key: "ar", label: "العربية" }, { key: "en", label: "English" }]} /></div>
        <div className="flex flex-wrap items-center justify-between gap-3"><span>{t("المظهر", "Appearance")}</span><Seg label={t("المظهر", "Appearance")} value={theme} onChange={v => { setTheme(v); apply("cyrene-theme", v, "data-cyrene-theme"); }} options={[{ key: "light", label: t("فاتح", "Light") }, { key: "dark", label: t("داكن", "Dark") }]} /></div>
        <div className="flex flex-wrap items-center justify-between gap-3"><span>{t("القائمة الجانبية", "Sidebar")}</span><Seg label={t("القائمة الجانبية", "Sidebar")} value={nav} onChange={v => { setNav(v); apply("cyrene-nav", v, "data-cyrene-nav"); }} options={[{ key: "full", label: t("كاملة", "Full") }, { key: "compact", label: t("مختصرة", "Compact") }]} /></div>
      </div>
    </Panel>
  );
}

function Accounts() {
  const { t, ar } = useT();
  const q = useControl("accounts");
  const owners = useControl("owners"), workers = useControl("workers"), guards = useControl("security-staff");
  const [role, setRole] = useState("all");
  const [search, setSearch] = useState("");
  const profile = useMemo(() => {
    const m = new Map<string, string>();
    owners.data?.rows.forEach(r => m.set(r.userId, `/owners/${r.id}`));
    workers.data?.rows.forEach(r => m.set(r.userId, `/workers/${r.id}`));
    guards.data?.rows.forEach(r => m.set(r.userId, `/security/staff/${r.id}`));
    return m;
  }, [owners.data, workers.data, guards.data]);
  const rows = q.data?.rows ?? [];
  const roles = [...new Set(rows.map(r => r.role))];
  const visible = rows.filter(r => (role === "all" || r.role === role) && matches(r, search, ["email", "phone"]));
  return (
    <Panel flush head={<div className="flex flex-wrap items-center gap-3">
      <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("البريد أو الهاتف", "Email or phone")} aria-label={t("بحث في الحسابات", "Search accounts")} /></div>
      <Chips value={role} onChange={setRole} items={[{ key: "all", label: t("الكل", "All"), count: rows.length }, ...roles.map(r => ({ key: r, label: codeLabel(r, ar), count: rows.filter(x => x.role === r).length }))]} />
    </div>} description={t("تُدار الحسابات من ملف صاحبها: الإيقاف وإعادة التفعيل وكلمة المرور.", "Accounts are managed from their owner's profile: suspend, reactivate and reset password.")}>
      {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : (
        <DataTable rows={visible} initialSort={{ key: "createdAt", dir: -1 }} empty={{ title: t("لا توجد حسابات مطابقة", "No accounts match") }} columns={[
          { key: "email", header: t("البريد", "Email"), render: r => profile.get(r.id) ? <Link className="cell-main hover:text-gold-ink" dir="ltr" href={profile.get(r.id)!}>{r.email}</Link> : <span className="cell-main" dir="ltr">{r.email}</span> },
          { key: "role", header: t("الدور", "Role"), value: r => codeLabel(r.role, ar), render: r => codeLabel(r.role, ar) }, { key: "phone", header: t("الهاتف", "Phone"), render: r => <span dir="ltr">{r.phone ?? "—"}</span> },
          { key: "createdAt", header: t("أُنشئ", "Created"), render: r => fmtDate(r.createdAt, ar) }, { key: "status", header: t("الحالة", "Status"), render: r => <Status code={r.status} /> },
        ]} />
      )}
    </Panel>
  );
}
