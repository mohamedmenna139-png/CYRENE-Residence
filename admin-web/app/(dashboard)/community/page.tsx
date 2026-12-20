"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, MessagesSquare, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, type Row } from "@/hooks/useControl";
import { fmtDateTime, useT } from "@/lib/ui";
import { matches } from "@/components/ui/DataTable";
import { Chips, Empty, ErrorState, Loading, PageHeader, Status, useAction, useFeedback } from "@/components/ui/kit";

type Post = { id: string; content: string; createdAt: string; owner: { fullName: string }; comments: { id: string; content: string; createdAt: string; owner?: { fullName: string } | null }[] };

export default function CommunityPage() {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const control = useControl("community", { refetch: 30_000 });
  const posts = useQuery({ queryKey: ["operations", "community"], queryFn: () => api.get<Post[]>("/operations/community"), refetchInterval: 30_000 });
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const rows = control.data?.rows ?? [];
  const comments = new Map((posts.data ?? []).map(p => [p.id, p.comments]));
  const visible = rows.filter(r => (filter === "all" || r.visibility === filter) && matches(r, search, ["ownerName", "content"]));
  const toggle = async (r: Row) => { if (await run(() => api.patch(`/control/community/${r.id}`, { visibility: r.visibility === "HIDDEN" ? "VISIBLE" : "HIDDEN" }), r.visibility === "HIDDEN" ? t("أصبح المنشور ظاهرًا", "Post is visible again") : t("أُخفي المنشور عن الملاك", "Post hidden from owners"))) await qc.invalidateQueries(); };
  const remove = async (path: string, what: string) => {
    if (!await confirm({ title: t(`حذف ${what} نهائيًا؟`, `Delete this ${what} permanently?`), body: t("لا يمكن التراجع عن الحذف. يمكن إخفاء المنشور بدلًا من حذفه.", "Deletion can't be undone. You can hide a post instead."), confirm: t("حذف نهائي", "Delete permanently"), danger: true })) return;
    if (await run(() => api.delete(path), t("تم الحذف", "Deleted"))) await qc.invalidateQueries();
  };
  const loading = control.isLoading || posts.isLoading, error = control.error ?? posts.error;
  return (
    <>
      <PageHeader title={t("مجتمع الملاك", "Owner community")} description={t("مراجعة ما ينشره الملاك. المنشور المخفي يبقى محفوظًا ولا يظهر في التطبيق.", "Moderate what owners post. A hidden post is kept but no longer shown in the app.")} />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="search-box"><Search aria-hidden /><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t("الكاتب أو المحتوى", "Author or content")} aria-label={t("بحث في المنشورات", "Search posts")} /></div>
        <Chips value={filter} onChange={setFilter} items={[["all", t("الكل", "All")], ["VISIBLE", t("ظاهرة", "Visible")], ["HIDDEN", t("مخفية", "Hidden")]].map(([key, label]) => ({ key, label, count: rows.filter(r => key === "all" || r.visibility === key).length }))} />
      </div>
      {loading ? <div className="panel"><Loading /></div> : error ? <div className="panel"><ErrorState error={error} retry={() => { control.refetch(); posts.refetch(); }} /></div>
        : !visible.length ? <div className="panel"><Empty icon={MessagesSquare} title={rows.length ? t("لا توجد منشورات مطابقة", "No posts match") : t("لا توجد منشورات بعد", "No posts yet")} /></div>
        : (
          <div className="flex flex-col gap-3 max-w-[860px]">
            {visible.map(r => (
              <article key={r.id} className={`panel p-5 ${r.visibility === "HIDDEN" ? "bg-surface-2" : ""}`}>
                <header className="flex flex-wrap items-start justify-between gap-3">
                  <div><div className="font-semibold">{r.ownerName}</div><div className="subtle text-[12.5px]">{fmtDateTime(r.createdAt, ar)}</div></div>
                  <div className="flex items-center gap-2">
                    <Status code={r.visibility} />
                    <button className="btn btn-sm" disabled={busy} onClick={() => toggle(r)}>{r.visibility === "HIDDEN" ? <><Eye aria-hidden />{t("إظهار", "Show")}</> : <><EyeOff aria-hidden />{t("إخفاء", "Hide")}</>}</button>
                    <button className="btn btn-sm btn-danger" disabled={busy} onClick={() => remove(`/operations/community/${r.id}`, t("المنشور", "post"))} aria-label={t("حذف المنشور", "Delete post")}><Trash2 aria-hidden /></button>
                  </div>
                </header>
                <p className="mt-3 whitespace-pre-wrap break-words text-[14.5px] leading-7">{r.content}</p>
                {(comments.get(r.id) ?? []).length > 0 && (
                  <details className="mt-3 border-t border-line pt-3">
                    <summary className="cursor-pointer text-[13px] font-medium">{t(`التعليقات (${r.commentCount})`, `Comments (${r.commentCount})`)}</summary>
                    <ul className="mt-2 flex flex-col gap-2">
                      {comments.get(r.id)!.map(c => (
                        <li key={c.id} className="flex items-start justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                          <div className="min-w-0"><div className="text-[12.5px] subtle">{c.owner?.fullName ?? ""} {fmtDateTime(c.createdAt, ar)}</div><p className="whitespace-pre-wrap break-words text-[13.5px]">{c.content}</p></div>
                          <button className="icon-btn" disabled={busy} onClick={() => remove(`/operations/community/comments/${c.id}`, t("التعليق", "comment"))} aria-label={t("حذف التعليق", "Delete comment")}><Trash2 aria-hidden /></button>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            ))}
          </div>
        )}
    </>
  );
}
