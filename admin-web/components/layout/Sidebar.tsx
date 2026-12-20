"use client";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAdmin } from "@/hooks/useControl";
import { useT } from "@/lib/ui";
import type { CommandCenter } from "@/types/admin";
import { HOME, NAV_GROUPS, type NavItem } from "./nav";

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const { ar, t } = useT();
  const cc = useAdmin<CommandCenter>("command-center");
  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = cc.data ? { review: cc.data.review, emergencies: cc.data.emergencies, complaints: cc.data.complaints, bookings: cc.data.bookings, appointments: cc.data.appointments, pendingRequests: cc.data.byStatus.PENDING ?? 0 } : null;
  const active = (href: string) => pathname === href || pathname.startsWith(href + "/");
  const link = (item: NavItem) => {
    const n = item.count && counts ? counts[item.count] : 0;
    const text = item.label[ar ? 0 : 1];
    return (
      <Link key={item.href} href={item.href} className="nav-link" aria-current={active(item.href) ? "page" : undefined} title={text}>
        <item.icon aria-hidden />
        <span className="hide-compact truncate">{text}</span>
        {n > 0 && <span className="nav-count hide-compact num" aria-label={t(`${n} بحاجة لإجراء`, `${n} need action`)}>{n > 99 ? "99+" : n}</span>}
      </Link>
    );
  };
  return (
    <>
      {open && <div className="side-shade" onClick={onClose} />}
      <nav className="sidebar" data-open={open} aria-label={t("القائمة الرئيسية", "Main menu")}>
        <Link href="/dashboard" className="sidebar-brand"><img src="/logo/cyrene-white.png" alt="CYRENE Residence" /></Link>
        <div className="sidebar-scroll">
          {link(HOME)}
          {NAV_GROUPS.map(g => (
            <div key={g.id} className="nav-section">
              <div className="nav-section-title">{g.label[ar ? 0 : 1]}</div>
              {g.items.map(link)}
            </div>
          ))}
        </div>
      </nav>
    </>
  );
}
