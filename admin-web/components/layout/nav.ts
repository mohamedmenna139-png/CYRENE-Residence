import {
  Bell, BookOpen, Building2, Bus, CalendarClock, CalendarDays, ClipboardList, ConciergeBell, HardHat, LayoutDashboard,
  KeyRound, LineChart, Mail, Map, Megaphone, MessageSquareWarning, MessagesSquare, QrCode, ScrollText, Settings,
  ShieldCheck, Siren, TriangleAlert, Wallet, Waves, Wrench, type LucideIcon,
} from "lucide-react";

/** `count` names a figure from /admin/command-center shown beside the link. */
export type NavItem = { href: string; label: [ar: string, en: string]; icon: LucideIcon; count?: "review" | "emergencies" | "complaints" | "bookings" | "appointments" | "pendingRequests" };
export type NavGroup = { id: string; label: [ar: string, en: string]; items: NavItem[] };

export const HOME: NavItem = { href: "/dashboard", label: ["مركز القيادة", "Command center"], icon: LayoutDashboard };

export const NAV_GROUPS: NavGroup[] = [
  { id: "property", label: ["العقارات", "Property"], items: [
    { href: "/owners", label: ["الملاك", "Owners"], icon: KeyRound },
    { href: "/units", label: ["الوحدات", "Units"], icon: Building2 },
    { href: "/master-plan", label: ["دليل المباني", "Building directory"], icon: Map },
  ] },
  { id: "operations", label: ["التشغيل", "Operations"], items: [
    { href: "/services", label: ["طلبات الخدمة", "Service requests"], icon: ConciergeBell, count: "pendingRequests" },
    { href: "/tasks", label: ["المهام", "Tasks"], icon: ClipboardList, count: "review" },
    { href: "/catalog", label: ["دليل الخدمات", "Service catalog"], icon: BookOpen },
    { href: "/facilities", label: ["المرافق والحجوزات", "Facilities"], icon: Waves, count: "bookings" },
    { href: "/workers", label: ["فريق العمل", "Workforce"], icon: HardHat },
    { href: "/resident-live", label: ["مكتب خدمات السكان", "Resident desk"], icon: Wrench },
    { href: "/transportation", label: ["المواصلات", "Transport"], icon: Bus },
  ] },
  { id: "security", label: ["الأمن", "Security"], items: [
    { href: "/security", label: ["مركز الأمن", "Security center"], icon: ShieldCheck },
    { href: "/invitations", label: ["دعوات QR", "QR invitations"], icon: QrCode },
    { href: "/incidents", label: ["الحوادث", "Incidents"], icon: TriangleAlert },
    { href: "/emergencies", label: ["الطوارئ", "Emergencies"], icon: Siren, count: "emergencies" },
  ] },
  { id: "community", label: ["المجتمع والتواصل", "Community"], items: [
    { href: "/announcements", label: ["الإعلانات والتنبيهات", "Announcements"], icon: Megaphone },
    { href: "/community", label: ["مجتمع الملاك", "Community posts"], icon: MessagesSquare },
    { href: "/complaints", label: ["الشكاوى", "Complaints"], icon: MessageSquareWarning, count: "complaints" },
    { href: "/appointments", label: ["المواعيد", "Appointments"], icon: CalendarClock, count: "appointments" },
    { href: "/calendar", label: ["التقويم", "Calendar"], icon: CalendarDays },
    { href: "/messages", label: ["الرسائل الداخلية", "Messages"], icon: Mail },
    { href: "/notifications", label: ["الإشعارات", "Notifications"], icon: Bell },
  ] },
  { id: "admin", label: ["المالية والتقارير", "Finance and reports"], items: [
    { href: "/payments", label: ["المدفوعات", "Payments"], icon: Wallet },
    { href: "/analytics", label: ["التقارير والتحليلات", "Reports"], icon: LineChart },
    { href: "/audit-trail", label: ["سجل العمليات", "Audit trail"], icon: ScrollText },
    { href: "/settings", label: ["الحسابات والإعدادات", "Accounts and settings"], icon: Settings },
  ] },
];
