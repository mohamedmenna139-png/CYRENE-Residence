"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { BellRing, CalendarPlus, Megaphone, QrCode, Receipt, Wrench } from "lucide-react";
import { fmtNumber, useT } from "@/lib/ui";

const CAIRO = "Africa/Cairo";

/** Counts up to `value` once, the first time real data arrives. Later refreshes show the new value directly. */
export function CountUp({ value, ar }: { value: number; ar: boolean }) {
  const [shown, setShown] = useState(value);
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !Number.isFinite(value)) { setShown(value); return; }
    done.current = true;
    if (value <= 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    let raf = 0; const start = performance.now(), dur = 900;
    const tick = (now: number) => { const p = Math.min(1, (now - start) / dur); setShown(Math.round(value * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    setShown(0); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmtNumber(shown, ar)}</>;
}

function useCairoClock() {
  const [now, setNow] = useState<Date | null>(null); // set after mount, so server and browser render the same markup
  useEffect(() => { setNow(new Date()); const id = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(id); }, []);
  return now;
}

const swell = (y: number, half: number, amp: number) => {
  let d = `M0 ${y} Q${half / 2} ${y - amp} ${half} ${y}`;
  for (let x = 2 * half; x <= 2400; x += half) d += ` T${x} ${y}`;
  return d;
};

type Pulse = { label: string; value: number; href: string; alert?: boolean };

/**
 * The Command Center's opening band: the coast at dusk, today's date and Cairo time, a one-line reading of the
 * compound from live records, and the actions an administrator starts most often.
 */
export function Horizon({ pulse, tools, attention }: { pulse: Pulse[]; tools?: ReactNode; attention: number }) {
  const { t, ar } = useT();
  const now = useCairoClock();
  const hour = now ? Number(new Intl.DateTimeFormat("en-GB", { timeZone: CAIRO, hour: "numeric", hourCycle: "h23" }).format(now)) : null;
  const greeting = hour === null ? "\u00a0" : hour < 12 && hour >= 4 ? t("صباح الخير", "Good morning") : hour < 17 && hour >= 4 ? t("مساء الخير", "Good afternoon") : t("مساء الخير", "Good evening");
  const loc = ar ? "ar-EG" : "en-GB";
  const date = now ? new Intl.DateTimeFormat(loc, { timeZone: CAIRO, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now) : "";
  const time = now ? new Intl.DateTimeFormat(loc, { timeZone: CAIRO, hour: "numeric", minute: "2-digit" }).format(now) : "";
  const actions = [
    { href: "/invitations?new=1", icon: QrCode, label: t("دعوة QR", "QR invitation") },
    { href: "/services?new=1", icon: Wrench, label: t("طلب خدمة", "Service request") },
    { href: "/announcements?new=1", icon: Megaphone, label: t("إعلان", "Announcement") },
    { href: "/payments?new=1", icon: Receipt, label: t("دفعة", "Payment") },
    { href: "/calendar", icon: CalendarPlus, label: t("التقويم", "Calendar") },
  ];
  return (
    <section className="horizon" aria-labelledby="horizon-title">
      <div className="horizon-photo" aria-hidden />
      <div className="horizon-body">
        <div className="horizon-top">
          <p className="horizon-date">{date}{time && <><span aria-hidden className="horizon-dot" /> <time className="num">{time}</time> {t("بتوقيت القاهرة", "Cairo time")}</>}</p>
          {tools && <div className="horizon-tools">{tools}</div>}
        </div>
        <h1 id="horizon-title" className="horizon-title">{greeting}</h1>
        <p className="horizon-lead" aria-live="polite">
          {pulse.length ? t("سايرين الآن", "CYRENE right now") : t("جارٍ قراءة السجلات…", "Reading live records…")}
          {pulse.map(p => (
            <Link key={p.href + p.label} href={p.href} className={p.alert && p.value > 0 ? "pulse pulse-alert" : "pulse"}>
              <b className="num"><CountUp value={p.value} ar={ar} /></b> {p.label}
            </Link>
          ))}
        </p>
        {pulse.length > 0 && attention === 0 && <p className="horizon-calm"><BellRing aria-hidden />{t("لا توجد بنود بحاجة إلى إجراء الآن.", "Nothing needs action right now.")}</p>}
        <nav className="horizon-actions" aria-label={t("إجراءات سريعة", "Quick actions")}>
          {actions.map(a => <Link key={a.href} href={a.href}><a.icon aria-hidden />{a.label}</Link>)}
        </nav>
      </div>
      {/* Two gold swells drawn twice as wide as the band; sliding them by half loops seamlessly. */}
      <svg className="horizon-waves" viewBox="0 0 2400 40" preserveAspectRatio="none" aria-hidden>
        <path className="w1" d={swell(22, 150, 9)} />
        <path className="w2" d={swell(30, 200, 6)} />
      </svg>
    </section>
  );
}
