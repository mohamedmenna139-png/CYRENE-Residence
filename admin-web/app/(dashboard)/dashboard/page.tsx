"use client";
import Link from "next/link";
import { CalendarClock, RotateCw, Star, Waves } from "lucide-react";
import { useAdmin } from "@/hooks/useControl";
import { actionLabel, entityLabel } from "@/lib/audit";
import { codeLabel, fmtDateTime, fmtMoney, fmtNumber, fmtRelative, useT } from "@/lib/ui";
import { ExportButtons } from "@/components/data/ImportExport";
import { BarList, MonthBars } from "@/components/ui/Charts";
import { Empty, ErrorState, Loading, Panel, Stars, Status } from "@/components/ui/kit";
import type { CommandCenter } from "@/types/admin";
import { CountUp, Horizon } from "@/components/dashboard/Horizon";

export default function CommandCenterPage() {
  const { t, ar } = useT();
  const q = useAdmin<CommandCenter>("command-center", 30_000);
  const d = q.data;
  const n = (v: number | null | undefined) => fmtNumber(v, ar);
  const s = d?.byStatus ?? {};
  const pipeline = d ? [
    { key: "PENDING", label: t("بانتظار الإسناد", "Waiting for assignment"), value: s.PENDING ?? 0, color: "rgb(var(--warn))", href: "/services?status=PENDING" },
    { key: "ASSIGNED", label: t("مُسندة", "Assigned"), value: s.ASSIGNED ?? 0, color: "rgb(var(--chart-1) / .55)", href: "/tasks?state=ASSIGNED" },
    { key: "IN_PROGRESS", label: t("قيد التنفيذ", "In progress"), value: s.IN_PROGRESS ?? 0, color: "rgb(var(--chart-1))", href: "/tasks?state=IN_PROGRESS" },
    { key: "COMPLETED", label: t("مكتملة ومعتمدة", "Completed and approved"), value: s.COMPLETED ?? 0, color: "rgb(var(--ok))", href: "/tasks?state=COMPLETED" },
  ] : [];
  const total = pipeline.reduce((a, p) => a + p.value, 0);
  const attention = d ? [
    [t("مهام بانتظار اعتماد المشرف", "Tasks awaiting supervisor approval"), d.review, "/tasks?state=AWAITING_APPROVAL"],
    [t("طلبات تجاوزت موعدها", "Requests past their scheduled time"), d.delayed, "/tasks?state=DELAYED"],
    [t("مهام أعيدت للعامل (معطلة)", "Tasks returned to the worker (blocked)"), d.returned, "/tasks?state=RETURNED"],
    [t("بلاغات طوارئ مفتوحة", "Open emergencies"), d.emergencies, "/emergencies"],
    [t("حوادث لم تُغلق", "Unresolved incidents"), d.incidents, "/incidents"],
    [t("شكاوى مفتوحة", "Open complaints"), d.complaints, "/complaints"],
    [t("حجوزات مرافق بانتظار الموافقة", "Reservations awaiting approval"), d.bookings, "/facilities"],
    [t("طلبات مواعيد بانتظار الرد", "Appointment requests awaiting reply"), d.appointments, "/appointments"],
  ] as [string, number, string][] : [];
  const attentionTotal = attention.reduce((a, [, v]) => a + v, 0);
  // Readings that complement the figure strip below rather than repeat it.
  const pulse = d ? [
    { label: attentionTotal === 1 ? t("بند بحاجة إلى إجراء", "item needs action") : t("بنود بحاجة إلى إجراء", "items need action"), value: attentionTotal, href: "#attention", alert: true },
    { label: (s.PENDING ?? 0) === 1 ? t("طلب بانتظار الإسناد", "request waiting for a worker") : t("طلبات بانتظار الإسناد", "requests waiting for a worker"), value: s.PENDING ?? 0, href: "/services?status=PENDING", alert: true },
    { label: d.qr.day === 1 ? t("دعوة QR صدرت اليوم", "QR invitation issued today") : t("دعوات QR صدرت اليوم", "QR invitations issued today"), value: d.qr.day, href: "/invitations" },
  ] : [];
  const exportRows = d ? [
    [t("الوحدات المسجلة", "Registered units"), d.units], [t("وحدات مملوكة", "Owned units"), d.owned], [t("وحدات بدون مالك", "Unowned units"), d.vacant], [t("الملاك", "Owners"), d.owners],
    [t("العاملون النشطون", "Active workers"), d.workers], [t("أفراد الأمن النشطون", "Active security staff"), d.guards], [t("عاملون في الحضور الآن", "Workers checked in"), d.attendance], [t("ورديات أمن مفتوحة", "Open security shifts"), d.shifts],
    ...pipeline.map(p => [p.label, p.value]), ...attention.map(([a, b]) => [a, b]),
    [t("زوار داخل الكمبوند", "Visitors inside"), d.visitors], [t("دعوات QR اليوم", "QR issued today"), d.qr.day], [t("دعوات QR هذا الشهر", "QR issued this month"), d.qr.month], [t("دعوات QR هذا العام", "QR issued this year"), d.qr.year],
    [t("مدفوعات هذا الشهر", "Paid this month"), d.payments.paidThisMonth], [t("مبالغ متأخرة", "Overdue amount"), d.payments.overdue],
  ].map(([k, v]) => ({ k, v })) : [];

  return (
    <>
      <Horizon attention={attentionTotal} pulse={pulse}
        tools={<><button className="btn" onClick={() => q.refetch()} disabled={q.isFetching}><RotateCw aria-hidden />{t("تحديث", "Refresh")}</button>
          <ExportButtons title={t("ملخص مركز القيادة", "Command center summary")} file="cyrene-command-center" rows={exportRows} columns={[{ header: t("المؤشر", "Indicator"), value: r => r.k }, { header: t("القيمة", "Value"), value: r => r.v }]} /></>} />
      {q.isLoading ? <div className="panel"><Loading rows={8} /></div> : q.isError || !d ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div> : (
        <div className="flex flex-col gap-5">
          <div className="ledger" style={{ "--cols": 5 } as React.CSSProperties}>
            <Link href="/units"><span className="caption">{t("الوحدات المسجلة", "Registered units")}</span><span className="figure"><CountUp value={d.units} ar={ar} /></span><span className="note">{t(`${n(d.owned)} مملوكة · ${n(d.vacant)} بدون مالك`, `${n(d.owned)} owned, ${n(d.vacant)} unowned`)}</span></Link>
            <Link href="/owners"><span className="caption">{t("الملاك المسجلون", "Registered owners")}</span><span className="figure"><CountUp value={d.owners} ar={ar} /></span><span className="note">{d.units ? t(`${n(Math.round((d.owned / d.units) * 100))}% من الوحدات لها مالك`, `${n(Math.round((d.owned / d.units) * 100))}% of units have an owner`) : "—"}</span></Link>
            <Link href="/workers"><span className="caption">{t("في الخدمة الآن", "On duty now")}</span><span className="figure"><CountUp value={d.attendance + d.shifts} ar={ar} /></span><span className="note">{t(`${n(d.attendance)} من ${n(d.workers)} عامل · ${n(d.shifts)} من ${n(d.guards)} أمن`, `${n(d.attendance)} of ${n(d.workers)} workers, ${n(d.shifts)} of ${n(d.guards)} guards`)}</span></Link>
            <Link href="/security"><span className="caption">{t("زوار داخل الكمبوند", "Visitors inside")}</span><span className="figure"><CountUp value={d.visitors} ar={ar} /></span><span className="note">{t("دخلوا ولم يُسجَّل خروجهم", "Entered with no exit logged")}</span></Link>
            <Link href="/emergencies"><span className="caption">{t("طوارئ وحوادث مفتوحة", "Open emergencies and incidents")}</span><span className={`figure ${d.emergencies + d.incidents ? "text-bad" : ""}`}><CountUp value={d.emergencies + d.incidents} ar={ar} /></span><span className="note">{t(`${n(d.emergencies)} طوارئ · ${n(d.incidents)} حوادث`, `${n(d.emergencies)} emergencies, ${n(d.incidents)} incidents`)}</span></Link>
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title={t("دورة المهام", "Task lifecycle")} description={t(`${n(total)} طلب خدمة مسجل`, `${n(total)} recorded service requests`)} actions={<Link className="btn btn-sm" href="/tasks">{t("لوحة المهام", "Task board")}</Link>}>
              {total ? <div className="pipeline mb-4" role="img" aria-label={pipeline.map(p => `${p.label} ${p.value}`).join(", ")}>{pipeline.map(p => p.value ? <i key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color, marginInlineEnd: 2 }} title={`${p.label}: ${p.value}`} /> : null)}</div> : null}
              <div className="grid sm:grid-cols-4 gap-x-6 mb-5">
                {pipeline.map(p => <Link key={p.key} href={p.href} className="stat-row flex-col !items-start gap-0.5"><span className="text-[12.5px] subtle inline-flex items-center"><i className="legend-dot" style={{ background: p.color }} />{p.label}</span><b className="display text-[22px]">{n(p.value)}</b></Link>)}
              </div>
              <h3 className="text-[14px] mb-2">{t("الطلبات حسب شهر الموعد", "Requests by scheduled month")}</h3>
              <MonthBars data={d.trend.map(m => ({ month: m.month, a: m.total, b: m.completed }))} a={t("كل الطلبات", "All requests")} b={t("المكتملة", "Completed")} />
            </Panel>
            <div className="flex flex-col gap-5">
              <Panel id="attention" className="scroll-mt-20" title={t("بحاجة إلى إجراء", "Needs action")}>
                {attention.map(([label, value, href]) => <Link key={href + label} href={href} className="stat-row"><span>{label}</span><b className={value ? "text-bad" : "subtle"}>{n(value)}</b></Link>)}
              </Panel>
              <Panel title={t("دعوات QR الصادرة", "QR invitations issued")} actions={<Link className="btn btn-sm" href="/invitations">{t("الدعوات", "Invitations")}</Link>}>
                <div className="ledger !border-0" style={{ "--cols": 3 } as React.CSSProperties}>
                  {[[t("اليوم", "Today"), d.qr.day], [t("هذا الشهر", "This month"), d.qr.month], [t("هذا العام", "This year"), d.qr.year]].map(([l, v]) => <div key={String(l)} className="!px-3 !py-1"><span className="caption">{l}</span><span className="figure !text-[22px]"><CountUp value={Number(v)} ar={ar} /></span></div>)}
                </div>
                {d.qr.unknown > 0 && <p className="subtle text-[12px] mt-2">{t(`${n(d.qr.unknown)} دعوة قديمة بلا تاريخ إصدار مسجل، ولا تُحسب في أي فترة.`, `${n(d.qr.unknown)} older invitations have no recorded issue date and are not counted in any period.`)}</p>}
              </Panel>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Panel title={t("الخدمات الأكثر طلبًا", "Most requested services")} actions={<Link className="btn btn-sm" href="/catalog">{t("الدليل", "Catalog")}</Link>}>
              <BarList items={d.types.slice(0, 7).map(x => ({ name: x.name, value: x.count }))} emptyTitle={t("لا توجد طلبات بعد", "No requests yet")} />
            </Panel>
            <Panel title={t("أداء العاملين", "Worker performance")} flush actions={<Link className="btn btn-sm" href="/analytics">{t("التقرير", "Report")}</Link>}>
              {d.workerPerformance.length ? <table className="table"><thead><tr><th>{t("العامل", "Worker")}</th><th className="num">{t("مكتملة", "Done")}</th><th className="num">{t("جارية", "Active")}</th><th>{t("التقييم", "Rating")}</th></tr></thead>
                <tbody>{d.workerPerformance.map(w => <tr key={w.id}><td><Link href={`/workers/${w.id}`} className="cell-main hover:text-gold-ink">{w.name}</Link></td><td className="num">{n(w.completed)}</td><td className="num">{n(w.active)}</td><td>{w.rating == null ? <span className="subtle text-[12px]">{t("لا تقييم", "No ratings")}</span> : <span className="num">★ {w.rating}</span>}</td></tr>)}</tbody></table>
                : <Empty title={t("لا توجد مهام مسندة بعد", "No assigned tasks yet")} />}
            </Panel>
            <Panel title={t("رضا الملاك", "Owner satisfaction")} description={t(`من ${n(d.satisfaction.rated)} تقييم بعد اعتماد المهمة`, `From ${n(d.satisfaction.rated)} ratings given after approval`)}>
              {d.satisfaction.rated ? <>
                <div className="flex items-baseline gap-2 mb-3"><Star className="text-gold" size={20} aria-hidden /><span className="display text-[30px] num">{d.satisfaction.average}</span><span className="subtle">/ 5</span></div>
                <BarList items={[...d.satisfaction.distribution].reverse().map(x => ({ name: String(x.stars), label: "★".repeat(x.stars), value: x.count }))} />
              </> : <Empty icon={Star} title={t("لا توجد تقييمات بعد", "No ratings yet")}>{t("يقيّم المالك المهمة بعد اعتماد المشرف لها.", "Owners rate a task after the supervisor approves it.")}</Empty>}
            </Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <Panel title={t("القادم", "Coming up")} actions={<Link className="btn btn-sm" href="/calendar">{t("التقويم", "Calendar")}</Link>}>
              {[...d.upcomingAppointments.map(a => ({ id: a.id, at: a.at, icon: CalendarClock, title: t("موعد مع الإدارة", "Appointment") + " — " + a.ownerName, status: a.status, href: "/appointments" })),
                ...d.upcomingBookings.map(b => ({ id: b.id, at: b.startsAt, icon: Waves, title: b.facility + " — " + b.ownerName, status: b.status, href: "/facilities" }))]
                .sort((a, b) => +new Date(a.at) - +new Date(b.at)).slice(0, 7)
                .map(i => <Link key={i.id} href={i.href} className="stat-row items-center"><span className="flex items-center gap-2 min-w-0"><i.icon size={15} className="text-gold-ink flex-none" aria-hidden /><span className="min-w-0"><span className="block truncate">{i.title}</span><span className="block text-[12px] subtle">{fmtDateTime(i.at, ar)}</span></span></span><Status code={i.status} /></Link>)}
              {!d.upcomingAppointments.length && !d.upcomingBookings.length && <Empty icon={CalendarClock} title={t("لا مواعيد أو حجوزات قادمة", "Nothing scheduled ahead")} />}
            </Panel>
            <Panel title={t("المدفوعات", "Payments")} actions={<Link className="btn btn-sm" href="/payments">{t("السجل", "Ledger")}</Link>}>
              <Link href="/payments?status=PAID" className="stat-row"><span>{t("مدفوع هذا الشهر", "Paid this month")}</span><b>{fmtMoney(d.payments.paidThisMonth, ar)}</b></Link>
              <Link href="/payments?status=PENDING" className="stat-row"><span>{t(`مستحق (${n(d.payments.pendingCount)})`, `Due (${n(d.payments.pendingCount)})`)}</span><b>{fmtMoney(d.payments.pending, ar)}</b></Link>
              <Link href="/payments?status=OVERDUE" className="stat-row"><span>{t(`متأخر السداد (${n(d.payments.overdueCount)})`, `Overdue (${n(d.payments.overdueCount)})`)}</span><b className={d.payments.overdue ? "text-bad" : ""}>{fmtMoney(d.payments.overdue, ar)}</b></Link>
              {d.payments.pastDueUnmarkedCount > 0 && <p className="text-[12px] text-warn mt-2">{t(`${n(d.payments.pastDueUnmarkedCount)} دفعة تجاوزت تاريخ الاستحقاق وما زالت مسجلة كمستحقة (${fmtMoney(d.payments.pastDueUnmarked, ar)}).`, `${n(d.payments.pastDueUnmarkedCount)} payments are past due but still recorded as due (${fmtMoney(d.payments.pastDueUnmarked, ar)}).`)}</p>}
            </Panel>
            <Panel title={t("آخر النشاط", "Recent activity")} actions={<Link className="btn btn-sm" href="/audit-trail">{t("السجل", "Audit trail")}</Link>}>
              {d.activity.length ? <ol className="timeline">{d.activity.slice(0, 6).map(a => <li key={a.id} className={a.outcome === "SUCCESS" ? "" : "muted"}><div className="text-[13px]"><b className="font-medium">{actionLabel(a.action, ar)}</b> <span className="subtle">— {entityLabel(a.entityType, ar)}</span></div><time>{a.actor ?? t("النظام", "System")} · {fmtRelative(a.at, ar)}</time></li>)}</ol> : <Empty title={t("لا يوجد نشاط مسجل", "No recorded activity")} />}
              {d.announcements.length > 0 && <><div className="divider my-3" /><h3 className="text-[13.5px] mb-1">{t("آخر الإعلانات", "Latest announcements")}</h3>{d.announcements.map(a => <Link key={a.id} href="/announcements" className="stat-row"><span className="truncate">{a.title}</span><span className="text-[12px] subtle whitespace-nowrap">{codeLabel(a.type, ar)}</span></Link>)}</>}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
