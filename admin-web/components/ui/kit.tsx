"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Info, RotateCw, X } from "lucide-react";
import { codeLabel, codeTone, cx, errorText, initials, mediaSrc, useT, type Tone } from "@/lib/ui";

/* ---------- Page structure ---------- */
export function PageHeader({ title, description, actions, crumbs }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: { href: string; label: string }[] }) {
  const { ar } = useT();
  const Sep = ar ? ChevronLeft : ChevronRight;
  return (
    <div className="page-head">
      <div className="min-w-0">
        {crumbs?.length ? (
          <nav className="crumbs" aria-label="Breadcrumb">
            {crumbs.map((c, i) => (
              <span key={c.href} className="inline-flex items-center gap-1.5">
                {i > 0 && <Sep size={13} aria-hidden />}
                <Link href={c.href}>{c.label}</Link>
              </span>
            ))}
          </nav>
        ) : null}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="toolbar no-print">{actions}</div>}
    </div>
  );
}

/** `head` holds controls (filters) where a heading would go; `title` is always a real heading. */
export function Panel({ id, title, head, description, actions, children, className, bodyClass, flush }: { id?: string; title?: ReactNode; head?: ReactNode; description?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; bodyClass?: string; flush?: boolean }) {
  return (
    <section id={id} className={cx("panel", className)}>
      {(title || head || actions) && (
        <header className="panel-head">
          <div className="min-w-0">
            {title && <h2>{title}</h2>}
            {head}
            {description && <p>{description}</p>}
          </div>
          {actions && <div className="toolbar no-print">{actions}</div>}
        </header>
      )}
      {flush ? children : <div className={cx("panel-body", bodyClass)}>{children}</div>}
    </section>
  );
}

/* ---------- Status ---------- */
export function Badge({ tone = "neutral", children, plain }: { tone?: Tone; children: ReactNode; plain?: boolean }) {
  return <span className={cx("badge", tone !== "neutral" && `tone-${tone}`, plain && "plain")}>{children}</span>;
}
export function Status({ code, tone }: { code: unknown; tone?: Tone }) {
  const { ar } = useT();
  if (code === null || code === undefined || code === "") return <span className="subtle">—</span>;
  return <Badge tone={tone ?? codeTone(code)}>{codeLabel(code, ar)}</Badge>;
}

export function Avatar({ name, url, size = 40 }: { name?: string | null; url?: string | null; size?: number }) {
  const src = mediaSrc(url);
  const [broken, setBroken] = useState(false);
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36) }} aria-hidden={!src}>
      {src && !broken ? <img src={src} alt={name ?? ""} onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

/* ---------- States ---------- */
export function Empty({ title, children, icon: Icon = Inbox, action }: { title: string; children?: ReactNode; icon?: typeof Inbox; action?: ReactNode }) {
  return (
    <div className="state">
      <Icon aria-hidden />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const { t } = useT();
  return (
    <div className="state bad" role="alert">
      <AlertTriangle aria-hidden />
      <h3>{t("تعذر تحميل البيانات", "These records didn't load")}</h3>
      <p>{errorText(error) || t("تحقّق من اتصال الخادم ثم أعد المحاولة.", "Check the server connection and try again.")}</p>
      {retry && <button className="btn btn-sm" onClick={retry}><RotateCw aria-hidden />{t("إعادة المحاولة", "Try again")}</button>}
    </div>
  );
}
export function Loading({ rows = 5 }: { rows?: number }) {
  const { t } = useT();
  return (
    <div className="panel-body" aria-busy="true" aria-label={t("جاري التحميل", "Loading")}>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton mb-3 h-9" style={{ width: `${92 - i * 7}%` }} />)}
    </div>
  );
}
export function Alert({ tone = "info", children }: { tone?: "ok" | "bad" | "warn" | "info"; children: ReactNode }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return <div className={`alert ${tone}`} role={tone === "bad" ? "alert" : "status"}><Icon aria-hidden /><div>{children}</div></div>;
}

/** Wraps a react-query result with consistent loading / error UI. */
export function QueryView<T>({ q, children, rows }: { q: { isLoading: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown }; children: (data: T) => ReactNode; rows?: number }) {
  if (q.isLoading) return <Loading rows={rows} />;
  if (q.isError || q.data === undefined) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  return <>{children(q.data)}</>;
}

/* ---------- Tabs / segmented ---------- */
export function Tabs<K extends string>({ tabs, value, onChange }: { tabs: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState("");
  // The scrollbar is hidden, so fade whichever physical edge still has tabs beyond it (RTL scrollLeft is negative).
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => { const max = el.scrollWidth - el.clientWidth, pos = Math.abs(el.scrollLeft), rtl = getComputedStyle(el).direction === "rtl"; if (max < 2) return setFade(""); const before = pos > 2, after = pos < max - 2; setFade((rtl ? (after ? "l" : "") + (before ? "r" : "") : (before ? "l" : "") + (after ? "r" : ""))); };
    measure(); el.addEventListener("scroll", measure, { passive: true }); const ro = new ResizeObserver(measure); ro.observe(el);
    return () => { el.removeEventListener("scroll", measure); ro.disconnect(); };
  }, [tabs.length]);
  useEffect(() => { const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]'); const box = ref.current; if (!el || !box) return; const a = el.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) box.scrollBy({ left: a.left < b.left ? a.left - b.left - 24 : a.right - b.right + 24, behavior: "smooth" }); }, [value]);
  return (
    <div ref={ref} className="tabs no-print" role="tablist" data-fade={fade || undefined}>
      {tabs.map(tb => (
        <button key={tb.key} role="tab" aria-selected={value === tb.key} onClick={() => onChange(tb.key)}>
          {tb.label}
          {tb.count !== undefined && <span className="count num">{tb.count}</span>}
        </button>
      ))}
    </div>
  );
}
export function Seg<K extends string>({ options, value, onChange, label }: { options: { key: K; label: string; icon?: ReactNode }[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => <button key={o.key} aria-pressed={value === o.key} onClick={() => onChange(o.key)}>{o.icon}{o.label}</button>)}
    </div>
  );
}
export function Chips<K extends string>({ items, value, onChange }: { items: { key: K; label: string; count?: number }[]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="chips no-print">
      {items.map(i => <button key={i.key} className="chip" aria-pressed={value === i.key} onClick={() => onChange(i.key)}>{i.label}{i.count !== undefined && <b>{i.count}</b>}</button>)}
    </div>
  );
}

/* ---------- Overlays ---------- */
function useEscape(onClose: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
}
export function Drawer({ title, subtitle, onClose, children, footer, wide }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useT();
  useEscape(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className={cx("drawer", wide && "drawer-wide")} role="dialog" aria-modal="true">
        <header>
          <div className="min-w-0"><h2>{title}</h2>{subtitle && <p className="subtle text-[13px] mt-0.5">{subtitle}</p>}</div>
          <button className="icon-btn" onClick={onClose} aria-label={t("إغلاق", "Close")}><X aria-hidden /></button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </aside>
    </>
  );
}
export function Modal({ title, onClose, children, footer, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const { t } = useT();
  useEscape(onClose);
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className={cx("modal", wide && "modal-wide")} role="dialog" aria-modal="true">
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={t("إغلاق", "Close")}><X aria-hidden /></button></header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </>
  );
}

/* ---------- Toasts + confirm ---------- */
type ToastItem = { id: number; text: string; bad?: boolean };
type Confirm = { title: string; body?: string; confirm: string; danger?: boolean; resolve: (v: boolean) => void };
const FeedbackCtx = createContext<{ toast: (text: string, bad?: boolean) => void; confirm: (o: Omit<Confirm, "resolve">) => Promise<boolean> } | null>(null);
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pending, setPending] = useState<Confirm | null>(null);
  const seq = useRef(0);
  const toast = useCallback((text: string, bad?: boolean) => {
    const id = ++seq.current;
    setToasts(t => [...t, { id, text, bad }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 7000 : 3800);
  }, []);
  const confirm = useCallback((o: Omit<Confirm, "resolve">) => new Promise<boolean>(resolve => setPending({ ...o, resolve })), []);
  const close = (v: boolean) => { pending?.resolve(v); setPending(null); };
  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={cx("toast", t.bad && "bad")} role={t.bad ? "alert" : "status"}>{t.bad ? <AlertTriangle aria-hidden /> : <CheckCircle2 aria-hidden />}<span>{t.text}</span></div>)}
      </div>
      {pending && (
        <Modal title={pending.title} onClose={() => close(false)} footer={<><ConfirmCancel onClick={() => close(false)} /><button className={cx("btn", pending.danger ? "btn-danger" : "btn-primary")} onClick={() => close(true)} autoFocus>{pending.confirm}</button></>}>
          {pending.body && <p className="subtle">{pending.body}</p>}
        </Modal>
      )}
    </FeedbackCtx.Provider>
  );
}
function ConfirmCancel({ onClick }: { onClick: () => void }) { const { t } = useT(); return <button className="btn" onClick={onClick}>{t("تراجع", "Go back")}</button>; }
export function useFeedback() {
  const c = useContext(FeedbackCtx);
  if (!c) throw new Error("FeedbackProvider missing");
  return c;
}

/** Runs a mutation with busy state, toast on success and readable error. */
export function useAction() {
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try { await work(); if (success) toast(success); return true; }
    catch (e) { toast(errorText(e), true); return false; }
    finally { setBusy(false); }
  }, [toast]);
  return { busy, run };
}

/* ---------- Forms / details ---------- */
export function Field({ label, required, hint, children, wide, invalid }: { label: string; required?: boolean; hint?: ReactNode; children: ReactNode; wide?: boolean; invalid?: boolean }) {
  return (
    <label className={cx("field", wide && "wide", invalid && "invalid")}>
      <span>{label}{required && <span className="req"> *</span>}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function DL({ items, cols }: { items: [label: string, value: ReactNode][]; cols?: number }) {
  const { t } = useT();
  return (
    <dl className="dl" style={cols ? ({ "--dl-cols": cols } as React.CSSProperties) : undefined}>
      {items.map(([k, v]) => {
        const missing = v === null || v === undefined || v === "" || v === "—";
        return <div key={k}><dt>{k}</dt><dd className={missing ? "missing" : ""}>{missing ? t("غير مسجل", "Not recorded") : v}</dd></div>;
      })}
    </dl>
  );
}
export function Stars({ value }: { value?: number | null }) {
  const { t } = useT();
  if (value == null) return <span className="subtle">{t("لم يُقيَّم", "Not rated")}</span>;
  return <span className="num" aria-label={`${value} / 5`}><span className="text-gold">{"★".repeat(Math.round(value))}</span><span className="text-line">{"★".repeat(5 - Math.round(value))}</span> <span className="subtle text-xs">{value}</span></span>;
}
