"use client";
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FileText, Paperclip, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api/client";
import { useControl, toPayload, type FieldDef, type Row } from "@/hooks/useControl";
import { codeLabel, errorText, isImage, mediaSrc, toLocalInput, useT } from "@/lib/ui";
import { Alert, Drawer, Field, Loading, useFeedback } from "@/components/ui/kit";

/** Short human label for a referenced record (never its database ID). */
export function refLabel(kind: string | undefined, r: Row) {
  if (!r) return "";
  if (kind === "units") return [r.number, r.building, r.block, r.ownerName].filter(Boolean).join(" — ");
  return [r.code, r.fullName ?? r.name ?? r.title].filter(Boolean).join(" — ");
}

export function RefPicker({ field, value, onChange, filter }: { field: FieldDef; value: string; onChange: (v: string) => void; filter?: (r: Row) => boolean }) {
  const { t, ar } = useT();
  const q = useControl(field.ref!, { refetch: 0 });
  const [search, setSearch] = useState("");
  const rows = (q.data?.rows ?? []).filter(r => (filter ? filter(r) : true));
  const options = rows.filter(r => r.id === value || !search || refLabel(field.ref, r).toLowerCase().includes(search.toLowerCase()) || String(r.email ?? "").toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="flex flex-col gap-1.5">
      {rows.length > 8 && <input className="input" placeholder={t("ابحث بالاسم أو الرقم", "Search by name or number")} value={search} onChange={e => setSearch(e.target.value)} />}
      <select value={value ?? ""} required={field.required} onChange={e => onChange(e.target.value)} aria-label={ar ? field.ar : field.en}>
        <option value="">{q.isLoading ? t("جاري التحميل…", "Loading…") : q.isError ? t("تعذر تحميل الخيارات", "Options didn't load") : rows.length ? t("اختر", "Select") : t("لا توجد خيارات متاحة", "Nothing available")}</option>
        {options.map(r => <option key={r.id} value={r.id}>{refLabel(field.ref, r) || codeLabel(r.status, ar)}</option>)}
      </select>
    </div>
  );
}

export function FileInput({ value, onChange, accept = "image/jpeg,image/png,image/webp,application/pdf" }: { value?: string; onChange: (url: string) => void; accept?: string }) {
  const { t } = useT();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const src = mediaSrc(value);
  return (
    <div className="flex flex-wrap items-center gap-3">
      {src && (isImage(value) ? <a href={src} target="_blank" rel="noreferrer" className="media-thumb h-14 w-14"><img src={src} alt="" /></a> : <a className="btn btn-sm" href={src} target="_blank" rel="noreferrer"><FileText aria-hidden />{t("فتح الملف", "Open file")}</a>)}
      <label className="btn btn-sm">
        <Upload aria-hidden />{busy ? t("جاري الرفع…", "Uploading…") : value ? t("استبدال", "Replace") : t("رفع ملف", "Upload file")}
        <input type="file" className="sr-only" accept={accept} disabled={busy} onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
          if (f.size > 10 * 1024 * 1024) { toast(t("الحد الأقصى 10 ميجابايت", "Files must be 10 MB or smaller"), true); return; }
          setBusy(true);
          try { onChange((await api.upload(f)).url); } catch (err) { toast(errorText(err), true); } finally { setBusy(false); }
        }} />
      </label>
      {value && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange("")}><Trash2 aria-hidden />{t("إزالة", "Remove")}</button>}
      {!value && <small className="subtle inline-flex items-center gap-1"><Paperclip size={13} aria-hidden />JPG, PNG, WEBP, PDF</small>}
    </div>
  );
}

export function FieldInput({ field, value, onChange, form }: { field: FieldDef; value: any; onChange: (v: any) => void; form: Row }) {
  const { t, ar } = useT();
  if (field.type === "file") return <FileInput value={value} onChange={onChange} />;
  if (field.type === "ref") {
    const filter = field.ref === "units" && form.ownerId && field.key === "unitId" ? (r: Row) => r.ownerId === form.ownerId
      : field.ref === "workers" ? (r: Row) => r.accountStatus === "ACTIVE" && r.status === "ACTIVE"
      : field.ref === "catalog" || field.ref === "facilities" ? (r: Row) => r.availability === "ACTIVE" : undefined;
    return <RefPicker field={field} value={value} onChange={onChange} filter={filter} />;
  }
  if (field.type === "select") return <select value={value ?? ""} required={field.required} onChange={e => onChange(e.target.value)}><option value="">{t("اختر", "Select")}</option>{field.options?.map(o => <option key={o} value={o}>{codeLabel(o, ar)}</option>)}</select>;
  if (field.type === "textarea") return <textarea value={value ?? ""} required={field.required} onChange={e => onChange(e.target.value)} />;
  return <input type={field.type ?? "text"} value={value ?? ""} required={field.required} min={field.min} max={field.max} step={field.type === "number" ? "any" : undefined}
    minLength={field.type === "password" ? 8 : undefined} autoComplete={field.type === "password" ? "new-password" : undefined} dir={["email", "password"].includes(field.type ?? "") || field.key.toLowerCase().endsWith("phone") ? "ltr" : undefined}
    onChange={e => onChange(e.target.value)} />;
}

const SECTIONS: Record<string, [string, string, string[]]> = {
  account: ["الحساب والدخول", "Account and sign-in", ["fullName", "email", "phone", "secondaryPhone", "password", "accountStatus", "specialty"]],
  person: ["البيانات الشخصية", "Personal details", ["code", "nationalId", "nationality", "birthDate", "gender", "address", "emergencyContactName", "emergencyContact", "department", "jobTitle", "hireDate", "supervisor"]],
  files: ["الصور والمستندات", "Photo and documents", ["profilePhotoUrl", "idPhotoUrl", "contractUrl", "documentUrl", "receiptUrl", "photoUrl", "attachmentUrl"]],
};

type Props = { kind: string; row?: Row | null; title?: string; onClose: () => void; onSaved?: (id: string) => void; defaults?: Row; hide?: string[] };

export function RecordDrawer({ kind, row, title, onClose, onSaved, defaults, hide = [] }: Props) {
  const { t, ar } = useT();
  const qc = useQueryClient();
  const { toast } = useFeedback();
  const q = useControl(kind, { refetch: 0 });
  const def = q.data?.definition;
  const editing = !!row?.id;
  const fields = useMemo(() => (def?.fields ?? []).filter(f => !(editing && f.createOnly) && !hide.includes(f.key)), [def, editing, hide]);
  const [form, setForm] = useState<Row | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  if (def && !form) {
    const next: Row = {};
    for (const f of def.fields) {
      if (editing && f.createOnly) continue;
      let v = row?.[f.key] ?? defaults?.[f.key] ?? (f.type === "select" && f.required !== false ? f.options?.[0] ?? "" : "");
      if (f.type === "datetime-local") v = toLocalInput(v);
      if (f.type === "date" && typeof v === "string") v = v.slice(0, 10);
      next[f.key] = v ?? "";
    }
    setForm(next);
  }
  const grouped = ["owners", "workers", "security-staff"].includes(kind);
  const order = grouped ? Object.entries(SECTIONS).map(([k, [a, e, keys]]) => ({ key: k, title: ar ? a : e, fields: fields.filter(f => keys.includes(f.key)) })) : [];
  const rest = grouped ? fields.filter(f => !Object.values(SECTIONS).some(s => s[2].includes(f.key))) : fields;
  const input = (f: FieldDef) => (
    <Field key={f.key} label={ar ? f.ar : f.en} required={f.required && !(editing && f.type === "password")} wide={f.type === "textarea" || f.type === "file"}>
      <FieldInput field={f} value={form?.[f.key]} form={form ?? {}} onChange={v => setForm(p => ({ ...p!, [f.key]: v, ...(f.key === "ownerId" && kind === "services" ? { unitId: "" } : {}) }))} />
    </Field>
  );
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true); setError("");
    try {
      const body = toPayload(def, form);
      const r = editing ? await api.patch<{ id: string }>(`/control/${kind}/${row!.id}`, body) : await api.post<{ id: string }>(`/control/${kind}`, body);
      await qc.invalidateQueries();
      toast(editing ? t("تم حفظ التعديلات", "Changes saved") : t("تمت الإضافة", "Record added"));
      onSaved?.(r.id); onClose();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <Drawer wide={fields.length > 10} title={title ?? (editing ? t("تعديل البيانات", "Edit details") : t("إضافة سجل", "Add record"))} subtitle={def ? (ar ? def.ar : def.en) : undefined} onClose={onClose}
      footer={<><button className="btn" onClick={onClose} type="button">{t("إلغاء", "Cancel")}</button><button className="btn btn-primary" form="record-form" disabled={busy || !form}>{busy ? t("جاري الحفظ…", "Saving…") : editing ? t("حفظ التعديلات", "Save changes") : t("إضافة", "Add")}</button></>}>
      {!def || !form ? <Loading rows={6} /> : (
        <form id="record-form" onSubmit={save} className="form-grid">
          {error && <div className="wide"><Alert tone="bad">{error}</Alert></div>}
          {order.map(s => s.fields.length ? [<div key={s.key} className="form-section">{s.title}</div>, ...s.fields.map(input)] : null)}
          {grouped && rest.length > 0 && <div className="form-section">{t("بيانات إضافية", "Additional details")}</div>}
          {rest.map(input)}
          {!editing && fields.some(f => f.type === "password") && <p className="wide subtle text-[12.5px]">{t("سيُطلب من المستخدم تغيير كلمة المرور المؤقتة عند أول دخول.", "The person will be asked to replace this temporary password at first sign-in.")}</p>}
        </form>
      )}
    </Drawer>
  );
}
