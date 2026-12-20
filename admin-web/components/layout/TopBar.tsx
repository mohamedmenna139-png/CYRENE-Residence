"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Building2, HardHat, KeyRound, Languages, LogOut, Menu, Moon, PanelLeft, Plus, Search, ShieldCheck, Sun } from "lucide-react";
import { api } from "@/lib/api/client";
import { useLocale } from "@/lib/i18n/LocaleProvider";
import { fmtRelative, useT } from "@/lib/ui";
import type { Notice, SearchHit } from "@/types/admin";

type Panel = "search" | "alerts" | "add" | "account" | null;
const icons = { owner: KeyRound, unit: Building2, worker: HardHat, security: ShieldCheck };

export function TopBar({ onMenu }: { onMenu: () => void }) {
  const { t, ar } = useT();
  const { setLocale } = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const bar = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [dark, setDark] = useState(false);
  // Follow the theme attribute so the icon stays right when Settings changes it.
  useEffect(() => { const el = document.documentElement; const sync = () => setDark(el.dataset.cyreneTheme === "dark"); sync(); const mo = new MutationObserver(sync); mo.observe(el, { attributes: true, attributeFilter: ["data-cyrene-theme"] }); return () => mo.disconnect(); }, []);
  useEffect(() => { const h = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(h); }, [q]);
  useEffect(() => {
    if (!panel) return;
    const away = (e: PointerEvent) => !bar.current?.contains(e.target as Node) && setPanel(null);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setPanel(null);
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [panel]);

  const search = useQuery({ queryKey: ["search", term], queryFn: () => api.get<SearchHit[]>("/admin/search?q=" + encodeURIComponent(term)), enabled: term.length >= 2 });
  const notices = useQuery({ queryKey: ["notices"], queryFn: () => api.get<Notice[]>("/management/notices"), refetchInterval: 60_000 });
  const me = useQuery({ queryKey: ["me"], queryFn: () => api.get<{ email?: string; user?: { email?: string } }>("/auth/me"), staleTime: 300_000 });
  const unread = (notices.data ?? []).filter(n => !n.readAt);
  const email = me.data?.email ?? me.data?.user?.email;

  const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
  const toggleTheme = () => { const next = dark ? "light" : "dark"; document.documentElement.dataset.cyreneTheme = next; save("cyrene-theme", next); setDark(!dark); };
  const toggleNav = () => { const next = document.documentElement.dataset.cyreneNav === "compact" ? "full" : "compact"; document.documentElement.dataset.cyreneNav = next; save("cyrene-nav", next); };
  const signOut = async () => { await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => null); await fetch("/auth-session", { method: "DELETE" }); qc.clear(); router.push("/login"); router.refresh(); };
  const toggle = (p: Panel) => setPanel(panel === p ? null : p);
  const go = (href: string) => { setPanel(null); setQ(""); router.push(href); };

  return (
    <header className="topbar" ref={bar}>
      <button className="icon-btn lg:hidden" onClick={onMenu} aria-label={t("فتح القائمة", "Open menu")}><Menu aria-hidden /></button>
      <button className="icon-btn hidden lg:inline-grid" onClick={toggleNav} aria-label={t("تصغير أو توسيع القائمة", "Collapse or expand menu")}><PanelLeft aria-hidden className="rtl:-scale-x-100" /></button>
      <div className="topbar-search">
        <Search aria-hidden />
        <input type="search" value={q} onChange={e => { setQ(e.target.value); setPanel("search"); }} onFocus={() => setPanel("search")}
          placeholder={t("ابحث عن مالك أو وحدة أو موظف أو رقم مرجعي", "Search owners, units, staff or reference numbers")} aria-label={t("بحث عام", "Search")} />
        {panel === "search" && term.length >= 2 && (
          <div className="popover" role="listbox">
            {search.isLoading && <p className="p-3 subtle text-[13px]">{t("جاري البحث…", "Searching…")}</p>}
            {search.isError && <p className="p-3 text-bad text-[13px]">{t("تعذر البحث الآن", "Search is unavailable right now")}</p>}
            {search.data?.map(h => { const I = icons[h.type]; return (
              <button key={h.type + h.id} className="popover-item" onClick={() => go(h.href)}>
                <I size={16} className="text-gold-ink flex-none" aria-hidden />
                <span className="min-w-0"><span className="block font-medium truncate">{h.title}</span>{h.subtitle && <span className="block text-[12px] subtle truncate">{h.subtitle}</span>}</span>
              </button>); })}
            {search.data && !search.data.length && <p className="p-3 subtle text-[13px]">{t("لا توجد نتائج مطابقة. جرّب الاسم أو رقم الوحدة أو البريد.", "Nothing matches. Try a name, unit number or email.")}</p>}
          </div>
        )}
      </div>
      <div className="topbar-tools relative">
        <button className="icon-btn" onClick={() => setLocale(ar ? "en" : "ar")} aria-label={ar ? "Switch to English" : "التحويل إلى العربية"} title={ar ? "English" : "العربية"}><Languages aria-hidden /></button>
        <button className="icon-btn" onClick={toggleTheme} aria-pressed={dark} aria-label={t("الوضع الليلي", "Dark mode")}>{dark ? <Sun aria-hidden /> : <Moon aria-hidden />}</button>
        <button className="icon-btn" onClick={() => toggle("alerts")} aria-expanded={panel === "alerts"} aria-label={t(`الإشعارات، ${unread.length} غير مقروء`, `Notifications, ${unread.length} unread`)}>
          <Bell aria-hidden />{unread.length > 0 && <span className="dot-badge num">{unread.length > 99 ? "99+" : unread.length}</span>}
        </button>
        <button className="btn btn-primary ms-1" onClick={() => toggle("add")} aria-expanded={panel === "add"}><Plus aria-hidden /><span className="hidden sm:inline">{t("إضافة", "New")}</span></button>
        <button className="btn btn-ghost" onClick={() => toggle("account")} aria-expanded={panel === "account"} aria-label={t("الحساب", "Account")}>
          <span className="avatar" style={{ width: 28, height: 28, fontSize: 11 }}>{(email ?? "A")[0].toUpperCase()}</span>
        </button>
        {panel === "alerts" && (
          <div className="popover popover-end">
            <div className="flex items-center justify-between px-2 py-1.5"><b className="text-[13.5px]">{t("الإشعارات", "Notifications")}</b><Link href="/notifications" className="text-[12.5px] text-gold-ink" onClick={() => setPanel(null)}>{t("عرض الكل", "View all")}</Link></div>
            {unread.slice(0, 6).map(n => <Link key={n.id} href="/notifications" className="popover-item" onClick={() => setPanel(null)}><span className="min-w-0"><span className="block font-medium truncate">{n.title}</span><span className="block text-[12px] subtle truncate">{n.body} — {fmtRelative(n.createdAt, ar)}</span></span></Link>)}
            {!unread.length && <p className="p-3 subtle text-[13px]">{t("لا توجد إشعارات جديدة.", "You're all caught up.")}</p>}
          </div>
        )}
        {panel === "add" && (
          <div className="popover popover-end" style={{ width: 260 }}>
            {[["/owners?new=1", t("مالك جديد", "New owner")], ["/units?new=1", t("وحدة جديدة", "New unit")], ["/services?new=1", t("طلب خدمة وإسناده", "Service request")], ["/facilities?new=1", t("حجز مرفق نيابة عن مالك", "Facility reservation")], ["/invitations?new=1", t("دعوة QR لزائر", "QR invitation")], ["/payments?new=1", t("تسجيل دفعة", "Record a payment")], ["/announcements?new=1", t("إعلان أو تنبيه", "Announcement")]].map(([href, label]) => (
              <button key={href} className="popover-item" onClick={() => go(href)}>{label}</button>
            ))}
          </div>
        )}
        {panel === "account" && (
          <div className="popover popover-end" style={{ width: 260 }}>
            <div className="px-2.5 py-2"><b className="block text-[13.5px]">{t("مدير النظام", "Administrator")}</b><span className="block subtle text-[12.5px] truncate" dir="ltr">{email ?? "—"}</span></div>
            <div className="divider my-1" />
            <button className="popover-item text-bad" onClick={signOut}><LogOut size={16} aria-hidden />{t("تسجيل الخروج", "Sign out")}</button>
          </div>
        )}
      </div>
    </header>
  );
}
