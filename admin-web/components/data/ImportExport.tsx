"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, FileUp, Printer } from "lucide-react";
import { api } from "@/lib/api/client";
import { download, printTable, readWorkbook, workbook } from "@/lib/workbook";
import { useControl, toPayload, type Row } from "@/hooks/useControl";
import { codeLabel, errorText, fmtDateTime, useT } from "@/lib/ui";
import { Alert, Badge, Modal, useFeedback } from "@/components/ui/kit";

export type ExportColumn = { header: string; value: (r: Row) => unknown };
const stamp = () => new Date().toISOString().slice(0, 10);

/** Excel and PDF of exactly the rows on screen (after filters), with business labels. */
export function ExportButtons({ title, file, columns, rows, summary }: { title: string; file: string; columns: ExportColumn[]; rows: Row[]; summary?: [string, string][] }) {
  const { t } = useT();
  const { toast } = useFeedback();
  const table = () => rows.map(r => columns.map(c => { const v = c.value(r); return v === null || v === undefined ? "" : v; }));
  return (
    <>
      <button className="btn" disabled={!rows.length} onClick={() => download(workbook([columns.map(c => c.header), ...table()]), `${file}-${stamp()}.xlsx`)}><FileSpreadsheet aria-hidden />Excel</button>
      <button className="btn" disabled={!rows.length} onClick={() => { try { printTable(title, columns.map(c => c.header), table(), { summary, generatedLabel: t("تاريخ الإصدار", "Generated"), countLabel: t("عدد السجلات", "Records") }); } catch (e) { toast(errorText(e), true); } }}><Printer aria-hidden />PDF</button>
    </>
  );
}

type Preview = { count: number; valid: boolean; errors: { row: number; message: string }[] };

/** Template → upload → server preview (validation + duplicate checks) → explicit confirmation → one transaction. */
export function ImportButton({ kind, label }: { kind: string; label?: string }) {
  const { t, ar } = useT();
  const def = useControl(kind, { refetch: 0 }).data?.definition;
  const [open, setOpen] = useState(false);
  if (!def?.create) return null;
  return (
    <>
      <button className="btn" onClick={() => setOpen(true)}><FileUp aria-hidden />{label ?? t("استيراد", "Import")}</button>
      {open && <ImportModal kind={kind} title={ar ? def.ar : def.en} onClose={() => setOpen(false)} />}
    </>
  );
}

function ImportModal({ kind, title, onClose }: { kind: string; title: string; onClose: () => void }) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { toast } = useFeedback();
  const def = useControl(kind, { refetch: 0 }).data?.definition;
  const fields = (def?.fields ?? []).filter(f => f.type !== "file");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const template = () => download(workbook([fields.map(f => (ar ? f.ar : f.en))]), `${kind}-import-template.xlsx`);
  const load = async (file: File) => {
    setBusy(true); setError(""); setPreview(null); setRows(null);
    try {
      const table = await readWorkbook(file);
      const headers = (table.shift() ?? []).map(h => h.trim().replace(/\s*\*$/, ""));
      const keys = headers.map(h => fields.find(f => [f.key, f.ar, f.en].includes(h))?.key);
      const unknown = headers.filter((h, i) => h && !keys[i]);
      if (unknown.length) throw Error(t("أعمدة غير معروفة: ", "Unknown columns: ") + unknown.join(", ") + t(" — استخدم القالب.", " — use the template."));
      if (new Set(keys.filter(Boolean)).size !== keys.filter(Boolean).length) throw Error(t("يوجد عمود مكرر في الملف.", "The file repeats a column."));
      const missing = fields.filter(f => f.required && !keys.includes(f.key)).map(f => (ar ? f.ar : f.en));
      if (missing.length) throw Error(t("أعمدة مطلوبة غير موجودة: ", "Required columns missing: ") + missing.join(", "));
      let data = table.filter(r => r.some(v => String(v).trim())).map(r => Object.fromEntries(keys.flatMap((k, i) => (k ? [[k, String(r[i] ?? "").trim()]] : []))));
      if (!data.length) throw Error(t("الملف لا يحتوي على صفوف.", "The file has no rows."));
      if (data.length > 100) throw Error(t("الحد الأقصى 100 صف في كل ملف.", "Import at most 100 rows per file."));
      // Excel stores dates as serial numbers; convert before validation.
      data = data.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => {
        const f = fields.find(x => x.key === k);
        if (f?.type?.startsWith("date") && /^\d+(\.\d+)?$/.test(v)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000).toISOString(); return [k, f.type === "date" ? d.slice(0, 10) : d]; }
        if (f?.type === "datetime-local" && v && !/Z|[+-]\d\d:?\d\d$/.test(v)) { const d = new Date(v); return [k, Number.isFinite(+d) ? d.toISOString() : v]; }
        return [k, v];
      })));
      const payload = data.map(r => toPayload(def, r));
      setRows(payload);
      setPreview(await api.post<Preview>(`/control/${kind}/preview`, { rows: payload }));
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const commit = async () => {
    if (!rows) return;
    setBusy(true); setError("");
    try {
      const r = await api.post<{ created: number }>(`/control/${kind}/import`, { rows });
      await qc.invalidateQueries();
      toast(t(`تم استيراد ${r.created} سجل`, `${r.created} records imported`));
      onClose();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const errorsByRow = new Map((preview?.errors ?? []).map(e => [e.row, e.message]));
  const shown = fields.filter(f => f.type !== "password").slice(0, 7);
  return (
    <Modal wide title={t("استيراد ", "Import ") + title} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" disabled={!preview?.valid || busy} onClick={commit}>{busy ? t("جاري الحفظ…", "Saving…") : t(`تأكيد استيراد ${preview?.count ?? 0} سجل`, `Confirm import of ${preview?.count ?? 0} records`)}</button></>}>
      <div className="flex flex-col gap-4">
        <ol className="flex flex-col gap-1.5 text-[13px] subtle list-decimal ps-5">
          <li>{t("حمّل القالب واملأ صفًا لكل سجل.", "Download the template and fill one row per record.")}</li>
          <li>{t("للحقول المرتبطة اكتب الرقم المرجعي أو البريد أو رقم الوحدة أو الاسم — لا حاجة لمعرّفات النظام.", "For linked records, write the reference number, email, unit number or name — no system IDs needed.")}</li>
          <li>{t("ارفع الملف لمراجعته. لن يُحفظ أي شيء قبل التأكيد، ويُرفض الملف كله إذا كان به صف غير صالح.", "Upload it for review. Nothing is saved until you confirm, and the whole file is refused if any row is invalid.")}</li>
        </ol>
        <div className="toolbar">
          <button className="btn" onClick={template}><FileDown aria-hidden />{t("تحميل القالب", "Download template")}</button>
          <label className="btn btn-primary"><FileUp aria-hidden />{busy ? t("جاري الفحص…", "Checking…") : t("اختيار ملف Excel أو CSV", "Choose Excel or CSV file")}<input type="file" className="sr-only" accept=".xlsx,.csv" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} /></label>
        </div>
        {error && <Alert tone="bad">{error}</Alert>}
        {preview && (preview.valid
          ? <Alert tone="ok">{t(`${preview.count} صف صالح وجاهز للحفظ.`, `${preview.count} rows are valid and ready to save.`)}</Alert>
          : <Alert tone="bad">{t(`يوجد ${preview.errors.length} صف به أخطاء. صحّح الملف ثم أعد رفعه.`, `${preview.errors.length} rows have problems. Fix the file and upload it again.`)}</Alert>)}
        {rows && preview && (
          <div className="panel table-wrap max-h-[340px]">
            <table className="table">
              <thead><tr><th>{t("الصف", "Row")}</th><th>{t("النتيجة", "Result")}</th>{shown.map(f => <th key={f.key}>{ar ? f.ar : f.en}</th>)}</tr></thead>
              <tbody>{rows.map((r, i) => {
                const msg = errorsByRow.get(i + 2);
                return <tr key={i}><td className="num">{i + 2}</td><td>{msg ? <span className="text-bad text-[12.5px]">{msg}</span> : <Badge tone="ok">{t("صالح", "Valid")}</Badge>}</td>{shown.map(f => <td key={f.key}>{f.type === "select" ? codeLabel(r[f.key], ar) : f.type === "datetime-local" ? fmtDateTime(r[f.key], ar) : String(r[f.key] ?? "")}</td>)}</tr>;
              })}</tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
