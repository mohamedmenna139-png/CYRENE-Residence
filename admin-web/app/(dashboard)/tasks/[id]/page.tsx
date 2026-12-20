"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Printer, RotateCcw, Square, SquareCheck } from "lucide-react";
import { api } from "@/lib/api/client";
import { useAdmin } from "@/hooks/useControl";
import { actionLabel } from "@/lib/audit";
import { codeLabel, fmtDateTime, mediaSrc, place, useT } from "@/lib/ui";
import { Alert, Badge, DL, ErrorState, Field, Loading, Panel, Stars, Status, useAction, useFeedback } from "@/components/ui/kit";

type Person = { id: string; fullName: string; phone: string | null };
type Task = {
  id: string; requestId: string; service: string; category: string; owner: Person; unit: { id: string; number: string; building: string | null; block: string | null }; worker: Person & { specialty: string };
  scheduledAt: string; confirmedTime: string | null; priority: string | null; deadline: string | null; description: string | null; status: string; state: string;
  startedAt: string | null; endedAt: string | null; checklist: Record<string, boolean> | null; beforePhotoUrl: string | null; afterPhotoUrl: string | null; workerReport: string | null;
  approvalStatus: string; supervisor: string | null; supervisorApprovedAt: string | null; supervisorNotes: string | null; ownerRating: number | null; ownerConfirmed: boolean; locationPings: number;
  history: { id: string; action: string; outcome: string; at: string; actor: string | null; actorRole: string | null }[];
};

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t, ar } = useT();
  const q = useAdmin<Task>(`tasks/${id}`, 30_000);
  if (q.isLoading) return <div className="panel"><Loading rows={8} /></div>;
  if (q.isError || !q.data) return <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div>;
  const k = q.data;
  const minutes = k.startedAt && k.endedAt ? Math.round((+new Date(k.endedAt) - +new Date(k.startedAt)) / 60000) : null;
  const duration = minutes == null ? null : minutes < 60 ? t(`${minutes} دقيقة`, `${minutes} min`) : t(`${Math.floor(minutes / 60)} س ${minutes % 60} د`, `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
  const checklist = Object.entries(k.checklist ?? {});
  return (
    <>
      <nav className="crumbs no-print"><Link href="/tasks">{t("المهام", "Tasks")}</Link><span>/</span><span>{k.service}</span></nav>
      <div className="page-head">
        <div>
          <div className="flex flex-wrap items-center gap-3"><h1>{k.service}</h1><Status code={k.state} />{k.priority && <Status code={k.priority} />}</div>
          <p>{k.category} · {t("وحدة ", "Unit ")}{k.unit.number} · {k.owner.fullName}</p>
        </div>
        <div className="toolbar no-print"><button className="btn" onClick={() => window.print()}><Printer aria-hidden />{t("طباعة تقرير المهمة", "Print task report")}</button></div>
      </div>
      <div className="ledger mb-5" style={{ "--cols": 4 } as React.CSSProperties}>
        <div><span className="caption">{t("الموعد المحدد", "Scheduled for")}</span><span className="figure sm">{fmtDateTime(k.confirmedTime ?? k.scheduledAt, ar)}</span>{k.deadline && <span className="note">{t("الموعد النهائي ", "Deadline ")}{fmtDateTime(k.deadline, ar)}</span>}</div>
        <div><span className="caption">{t("بدء التنفيذ", "Work started")}</span><span className="figure sm">{fmtDateTime(k.startedAt, ar)}</span></div>
        <div><span className="caption">{t("انتهاء التنفيذ", "Work finished")}</span><span className="figure sm">{fmtDateTime(k.endedAt, ar)}</span>{duration && <span className="note">{t("المدة ", "Duration ")}{duration}</span>}</div>
        <div><span className="caption">{t("تقييم المالك", "Owner rating")}</span><span className="figure sm"><Stars value={k.ownerRating} /></span><span className="note">{k.ownerConfirmed ? t("أكد المالك الاستلام", "Owner confirmed completion") : t("لم يؤكد المالك بعد", "Owner hasn't confirmed")}</span></div>
      </div>
      {k.state === "AWAITING_APPROVAL" && <Review task={k} />}
      <div className="grid gap-5 xl:grid-cols-[3fr_2fr] mt-5">
        <div className="flex flex-col gap-5">
          <Panel title={t("دليل التنفيذ", "Completion evidence")} description={t("الصور والتقرير مرفوعة من تطبيق العامل، ولا يمكن للإدارة تعديلها.", "Photos and report are uploaded from the worker app and can't be edited by management.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              {([[t("قبل التنفيذ", "Before"), k.beforePhotoUrl], [t("بعد التنفيذ", "After"), k.afterPhotoUrl]] as const).map(([label, url]) => (
                <figure key={label} className="flex flex-col gap-2">
                  <figcaption className="text-[12.5px] font-semibold subtle">{label}</figcaption>
                  {url ? <a href={mediaSrc(url)!} target="_blank" rel="noreferrer"><img src={mediaSrc(url)!} alt={label} className="w-full aspect-[4/3] object-cover rounded-lg border border-line" /></a>
                    : <div className="w-full aspect-[4/3] rounded-lg border border-dashed border-line grid place-items-center subtle text-[13px]">{t("لم تُرفع صورة", "No photo uploaded")}</div>}
                </figure>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div><h3 className="text-[13px] font-semibold mb-2">{t("تقرير العامل", "Worker report")}</h3><p className={k.workerReport ? "whitespace-pre-wrap" : "subtle"}>{k.workerReport ?? t("لا يوجد تقرير", "No report submitted")}</p></div>
              <div><h3 className="text-[13px] font-semibold mb-2">{t("قائمة التحقق", "Checklist")}</h3>
                {checklist.length ? <ul className="flex flex-col gap-1.5">{checklist.map(([item, done]) => <li key={item} className="flex items-center gap-2 text-[13.5px]">{done ? <SquareCheck size={16} className="text-ok" aria-label={t("تم", "Done")} /> : <Square size={16} className="subtle" aria-label={t("لم يتم", "Not done")} />}{item}</li>)}</ul> : <p className="subtle">{t("لا توجد قائمة تحقق", "No checklist submitted")}</p>}
              </div>
            </div>
            <p className="subtle text-[12.5px] mt-4">{t(`نقاط تتبع الموقع المسجلة أثناء التنفيذ: ${k.locationPings}`, `Location check-ins recorded during the job: ${k.locationPings}`)}</p>
          </Panel>
          <Panel title={t("مراجعة المشرف", "Supervisor review")}>
            {k.approvalStatus === "NOT_SUBMITTED" ? <p className="subtle">{t("لم يرسل العامل المهمة للمراجعة بعد.", "The worker hasn't submitted the task for review yet.")}</p> : (
              <DL items={[[t("نتيجة المراجعة", "Review result"), <Status key="a" code={k.approvalStatus} />], [t("المراجع", "Reviewed by"), k.supervisor], [t("وقت المراجعة", "Reviewed at"), k.supervisorApprovedAt ? fmtDateTime(k.supervisorApprovedAt, ar) : null], [t("ملاحظات المشرف", "Supervisor notes"), k.supervisorNotes]]} />
            )}
          </Panel>
        </div>
        <div className="flex flex-col gap-5">
          <Panel title={t("أطراف المهمة", "People and place")}>
            <DL cols={1} items={[
              [t("المالك", "Owner"), <Link key="o" className="hover:text-gold-ink font-medium" href={`/owners/${k.owner.id}`}>{k.owner.fullName}</Link>], [t("هاتف المالك", "Owner phone"), k.owner.phone ? <span dir="ltr">{k.owner.phone}</span> : null],
              [t("الوحدة", "Unit"), <Link key="u" className="hover:text-gold-ink font-medium" href={`/units/${k.unit.id}`}>{[place(t("بلوك ", "Block "), k.unit.block), place(t("مبنى ", "Building "), k.unit.building), place(t("وحدة ", "Unit "), k.unit.number)].filter(Boolean).join(" · ")}</Link>],
              [t("العامل", "Worker"), <Link key="w" className="hover:text-gold-ink font-medium" href={`/workers/${k.worker.id}`}>{k.worker.fullName}</Link>], [t("التخصص", "Specialty"), k.worker.specialty],
              [t("وصف الطلب", "Request description"), k.description],
            ]} />
          </Panel>
          <Panel title={t("سجل المهمة", "Task history")}>
            {k.history.length ? <ol className="timeline">{k.history.map(h => (
              <li key={h.id} className={h.outcome === "SUCCESS" ? "" : "muted"}>
                <div className="text-[13.5px] font-medium">{actionLabel(h.action, ar)}{h.outcome !== "SUCCESS" && <Badge tone="bad" plain>{codeLabel(h.outcome, ar)}</Badge>}</div>
                <div className="text-[12px] subtle">{fmtDateTime(h.at, ar)}{h.actor && <> · <span dir="ltr">{h.actor}</span></>}</div>
              </li>
            ))}</ol> : <p className="subtle">{t("لا توجد أحداث مسجلة لهذه المهمة.", "No events recorded for this task.")}</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}

/** Uses the existing supervisor workflow: approval completes the request, return sends it back to the worker with a reason. */
function Review({ task }: { task: Task }) {
  const { t } = useT();
  const qc = useQueryClient();
  const { confirm } = useFeedback();
  const { busy, run } = useAction();
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const missing = [!task.beforePhotoUrl && t("صورة قبل", "before photo"), !task.afterPhotoUrl && t("صورة بعد", "after photo")].filter(Boolean) as string[];
  const decide = async (kind: "approve" | "reject") => {
    if (kind === "reject") { setTried(true); if (!notes.trim()) return; }
    const ok = await confirm(kind === "approve"
      ? { title: t("اعتماد إنجاز المهمة؟", "Approve this task?"), body: t("سيُغلق الطلب كمكتمل ويُبلَّغ المالك والعامل.", "The request closes as completed and the owner and worker are notified."), confirm: t("اعتماد", "Approve") }
      : { title: t("إعادة المهمة للعامل؟", "Return this task to the worker?"), body: t("ستعود المهمة قيد التنفيذ ويصل سبب الإعادة للعامل.", "The task goes back in progress and the worker receives your reason."), confirm: t("إعادة للتعديل", "Return for rework"), danger: true });
    if (!ok) return;
    if (await run(() => api.patch(`/workforce/tasks/${task.id}/${kind}`, notes.trim() ? { notes: notes.trim() } : {}), kind === "approve" ? t("تم اعتماد المهمة", "Task approved") : t("أُعيدت المهمة للعامل", "Task returned to the worker"))) { setNotes(""); await qc.invalidateQueries(); }
  };
  return (
    <Panel title={<span className="flex items-center gap-2"><Clock size={17} className="text-gold-ink" aria-hidden />{t("بانتظار اعتمادك", "Waiting for your review")}</span>} className="border-gold/60">
      <div className="flex flex-col gap-4">
        {missing.length > 0 && <Alert tone="warn">{t("ينقص دليل التنفيذ: ", "Evidence is missing: ")}{missing.join("، ")}. {t("يمكن إعادة المهمة للعامل لاستكمالها.", "You can return the task to the worker to complete it.")}</Alert>}
        <Field label={t("ملاحظات المراجعة", "Review notes")} hint={t("مطلوبة عند الإعادة للتعديل، وتصل للعامل.", "Required when returning the task; the worker receives them.")} invalid={tried && !notes.trim()}>
          <textarea rows={3} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2 justify-end">
          <button className="btn btn-danger" disabled={busy} onClick={() => decide("reject")}><RotateCcw aria-hidden />{t("إعادة للتعديل", "Return for rework")}</button>
          <button className="btn btn-ok" disabled={busy} onClick={() => decide("approve")}><CheckCircle2 aria-hidden />{t("اعتماد الإنجاز", "Approve completion")}</button>
        </div>
      </div>
    </Panel>
  );
}
