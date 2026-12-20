"use client";
import { useLocale } from "@/lib/i18n/LocaleProvider";

export type Tone = "ok" | "warn" | "bad" | "info" | "gold" | "neutral";

/** Business names for the codes the API stores. Codes are never changed, only displayed. */
const CODES: Record<string, [ar: string, en: string, tone?: Tone]> = {
  APARTMENT: ["شقة", "Apartment"], STUDIO: ["ستوديو", "Studio"], UNIT: ["وحدة", "Unit"], VILLA: ["فيلا", "Villa"],
  PENDING: ["بانتظار الإجراء", "Pending", "warn"], ASSIGNED: ["مُسندة", "Assigned", "info"], IN_PROGRESS: ["قيد التنفيذ", "In progress", "info"],
  COMPLETED: ["مكتملة", "Completed", "ok"], CANCELLED: ["ملغاة", "Cancelled", "neutral"], DELAYED: ["متأخرة", "Delayed", "bad"],
  AWAITING_APPROVAL: ["بانتظار الاعتماد", "Awaiting approval", "gold"], RETURNED: ["أعيدت للتعديل", "Returned for rework", "bad"],
  NOT_SUBMITTED: ["لم تُسلّم بعد", "Not submitted", "neutral"], APPROVED: ["معتمدة", "Approved", "ok"], REJECTED: ["مرفوضة", "Rejected", "bad"],
  CONFIRMED: ["مؤكد", "Confirmed", "ok"], DONE: ["تم", "Done", "ok"],
  OPEN: ["مفتوح", "Open", "bad"], ACKNOWLEDGED: ["تم الاستلام", "Acknowledged", "warn"], RESOLVED: ["تم الحل", "Resolved", "ok"],
  COLLECTED: ["تم التسليم", "Collected", "ok"], PAID: ["مدفوع", "Paid", "ok"], OVERDUE: ["متأخر السداد", "Overdue", "bad"],
  ACTIVE: ["نشط", "Active", "ok"], INACTIVE: ["غير متاح", "Unavailable", "neutral"], SUSPENDED: ["موقوف", "Suspended", "bad"], ON_LEAVE: ["في إجازة", "On leave", "warn"],
  EXPIRED: ["منتهية", "Expired", "neutral"], USED: ["مستخدمة", "Used", "info"], SCHEDULED: ["مجدولة", "Scheduled", "info"],
  OWNED: ["مملوكة", "Owned", "ok"], VACANT: ["بدون مالك", "Unowned", "neutral"], VISIBLE: ["ظاهر", "Visible", "ok"], HIDDEN: ["مخفي", "Hidden", "neutral"],
  FROM_OWNER: ["من المالك", "From owner", "info"], AGAINST_OWNER: ["ضد المالك", "Against owner", "warn"],
  LOW: ["منخفضة", "Low", "neutral"], NORMAL: ["عادية", "Normal", "info"], MEDIUM: ["متوسطة", "Medium", "warn"], HIGH: ["مرتفعة", "High", "bad"], URGENT: ["عاجلة", "Urgent", "bad"],
  ANNOUNCEMENT: ["إعلان", "Announcement", "info"], ALERT: ["تنبيه", "Alert", "warn"], EVENT: ["فعالية", "Event", "gold"], NEWS: ["خبر", "News", "neutral"], MAINTENANCE: ["صيانة", "Maintenance", "warn"], GENERAL: ["عام", "General", "neutral"],
  MEDICAL: ["طبية", "Medical", "bad"], FIRE: ["حريق", "Fire", "bad"], SECURITY: ["أمن", "Security", "info"], OTHER: ["أخرى", "Other", "neutral"],
  ADMIN: ["الإدارة", "Administration", "gold"], OWNER: ["مالك", "Owner", "info"], WORKER: ["عامل", "Worker", "neutral"], FAMILY: ["فرد أسرة", "Family member", "neutral"],
  SUCCESS: ["تمت", "Succeeded", "ok"], FAILURE: ["فشلت", "Failed", "bad"],
  MALE: ["ذكر", "Male"], FEMALE: ["أنثى", "Female"],
  CLEANING: ["نظافة", "Cleaning"], PLUMBING: ["سباكة", "Plumbing"], ELECTRICITY: ["كهرباء", "Electricity"], AIR_CONDITIONING: ["تكييف", "Air conditioning"], GARDENING: ["حدائق", "Gardening"], POOLS: ["حمامات سباحة", "Pools"], REPAIRS: ["إصلاحات", "Repairs"], GENERAL_MAINTENANCE: ["صيانة عامة", "General maintenance"],
  IN_PROGRESS_PATROL: ["دورية جارية", "Patrol in progress", "info"],
};

export const codeLabel = (code: unknown, ar: boolean) => {
  if (code === null || code === undefined || code === "") return "—";
  const c = CODES[String(code).toUpperCase()];
  return c ? c[ar ? 0 : 1] : String(code);
};
export const codeTone = (code: unknown): Tone => CODES[String(code ?? "").toUpperCase()]?.[2] ?? "neutral";

const tag = (ar: boolean) => (ar ? "ar-EG-u-nu-latn" : "en-GB");
const valid = (v: unknown) => v !== null && v !== undefined && v !== "" && Number.isFinite(+new Date(v as string));
export const fmtDate = (v: unknown, ar: boolean) => (valid(v) ? new Date(v as string).toLocaleDateString(tag(ar), { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Cairo" }) : "—");
export const fmtTime = (v: unknown, ar: boolean) => (valid(v) ? new Date(v as string).toLocaleTimeString(tag(ar), { hour: "numeric", minute: "2-digit", timeZone: "Africa/Cairo" }) : "—");
export const fmtDateTime = (v: unknown, ar: boolean) => (valid(v) ? `${fmtDate(v, ar)}، ${fmtTime(v, ar)}`.replace("،", ar ? "،" : ",") : "—");
export const fmtNumber = (v: unknown, ar: boolean, digits = 0) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? "—" : Number(v).toLocaleString(tag(ar), { maximumFractionDigits: digits }));
export const fmtMoney = (v: unknown, ar: boolean) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? "—" : `${Number(v).toLocaleString(tag(ar), { maximumFractionDigits: 2 })} ${ar ? "ج.م" : "EGP"}`);
export const fmtMonth = (key: string, ar: boolean) => { const [y, m] = key.split("-").map(Number); return y && m ? new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString(tag(ar), { month: "short", year: "2-digit" }) : key; };
export function fmtRelative(v: unknown, ar: boolean) {
  if (!valid(v)) return "—";
  const diff = (Date.now() - +new Date(v as string)) / 60000;
  const rtf = new Intl.RelativeTimeFormat(ar ? "ar" : "en", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(-Math.round(diff), "minute");
  if (abs < 1440) return rtf.format(-Math.round(diff / 60), "hour");
  if (abs < 43200) return rtf.format(-Math.round(diff / 1440), "day");
  return fmtDate(v, ar);
}
export const toLocalInput = (v: unknown) => { if (!valid(v)) return ""; const d = new Date(v as string); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const initials = (name?: string | null) => (name ?? "").trim().split(/\s+/).slice(0, 2).map(p => p[0] ?? "").join("").toUpperCase() || "؟";
export const mediaSrc = (url?: string | null) => (!url ? null : url.startsWith("/media/") || url.startsWith("/uploads/") ? "/api" + url : url.startsWith("/api/") || url.startsWith("http") ? url : null);
export const isImage = (url?: string | null, mime?: string) => !!url && (mime ? mime.startsWith("image/") : !/\.pdf$/i.test(url));
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e ?? ""));
export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(" ");

/** Arabic/English pair helper bound to the current locale. */
export function useT() {
  const { locale } = useLocale();
  const ar = locale === "ar";
  return { ar, locale, t: (a: string, e: string) => (ar ? a : e) };
}

/** "Block 2" style labels: short codes ("2", "A1") get the word in front; free text ("Zone A", "Block 1") is shown as entered. */
export const place = (prefix: string, v?: string | null) => (!v ? "" : v.length <= 4 && !/\s/.test(v) ? prefix + v : v);
