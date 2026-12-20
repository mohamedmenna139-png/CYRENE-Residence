"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { api } from "@/lib/api/client";
import { cx, fmtDateTime, fmtRelative, useT } from "@/lib/ui";
import { Chips, Empty, ErrorState, Loading, PageHeader, useAction } from "@/components/ui/kit";

type Notice = { id: string; title: string; body: string; createdAt: string; readAt: string | null };

export default function NotificationsPage() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { busy, run } = useAction();
  const q = useQuery({ queryKey: ["management", "notices"], queryFn: () => api.get<Notice[]>("/management/notices"), refetchInterval: 30_000 });
  const [filter, setFilter] = useState<"all" | "unread">("unread");
  const rows = q.data ?? [];
  const unread = rows.filter(n => !n.readAt);
  const visible = filter === "unread" ? unread : rows;
  const refresh = () => qc.invalidateQueries({ queryKey: ["management"] });
  const markAll = async () => { if (await run(async () => { for (const n of unread) await api.patch(`/management/notices/${n.id}/read`); }, t("تم تعليم الكل كمقروء", "All marked as read"))) await refresh(); };
  const mark = async (n: Notice) => { if (await run(() => api.patch(`/management/notices/${n.id}/read`))) await refresh(); };
  return (
    <>
      <PageHeader title={t("الإشعارات", "Notifications")} description={t("تنبيهات النظام الموجهة لحساب الإدارة.", "System notices addressed to the administration account.")}
        actions={unread.length > 0 ? <button className="btn" disabled={busy} onClick={markAll}><CheckCheck aria-hidden />{t("تعليم الكل كمقروء", "Mark all as read")}</button> : undefined} />
      <div className="mb-4"><Chips value={filter} onChange={setFilter} items={[{ key: "unread", label: t("غير مقروءة", "Unread"), count: unread.length }, { key: "all", label: t("الكل", "All"), count: rows.length }]} /></div>
      <div className="panel max-w-[860px]">
        {q.isLoading ? <Loading /> : q.isError ? <ErrorState error={q.error} retry={() => q.refetch()} /> : !visible.length ? <Empty icon={Bell} title={filter === "unread" ? t("لا توجد إشعارات جديدة", "No new notifications") : t("لا توجد إشعارات", "No notifications")} /> : (
          <ul>{visible.map(n => (
            <li key={n.id} className={cx("flex items-start gap-4 px-5 py-4 border-b border-line last:border-0", !n.readAt && "bg-gold/5")}>
              <i className="legend-dot mt-2" style={{ background: n.readAt ? "transparent" : "rgb(var(--gold))" }} aria-hidden />
              <div className="min-w-0 flex-1"><div className={cx("text-[14px]", !n.readAt && "font-semibold")}>{n.title}</div><p className="text-[13.5px] text-muted whitespace-pre-wrap">{n.body}</p><div className="subtle text-[12px] mt-1" title={fmtDateTime(n.createdAt, ar)}>{fmtRelative(n.createdAt, ar)}</div></div>
              {!n.readAt && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => mark(n)}>{t("تعليم كمقروء", "Mark read")}</button>}
            </li>
          ))}</ul>
        )}
      </div>
    </>
  );
}
