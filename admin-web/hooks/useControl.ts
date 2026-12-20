"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export type FieldDef = { key: string; ar: string; en: string; type?: string; required?: boolean; options?: string[]; ref?: string; meta?: boolean; createOnly?: boolean; min?: number; max?: number };
export type Definition = { ar: string; en: string; columns: string[]; fields: FieldDef[]; create?: boolean; edit?: boolean; date?: string };
export type Row = Record<string, any>;
export type ControlData = { definition: Definition; labels: Record<string, [string, string]>; rows: Row[]; limited: boolean };

/** Rows from the generic admin record API (/control/:kind), refreshed every minute. */
export function useControl(kind: string, opts: { enabled?: boolean; refetch?: number } = {}) {
  return useQuery({ queryKey: ["control", kind], queryFn: () => api.get<ControlData>("/control/" + kind), refetchInterval: opts.refetch ?? 60_000, enabled: opts.enabled ?? true });
}

export function useAdmin<T>(path: string | null, refetch = 60_000) {
  return useQuery({ queryKey: ["admin", path], queryFn: () => api.get<T>("/admin/" + path), enabled: !!path, refetchInterval: refetch });
}

export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries();
}

/** Sends a create/update through the control API with date-time fields as ISO strings. */
export function toPayload(def: Definition | undefined, form: Row) {
  return Object.fromEntries(Object.entries(form).map(([k, v]) => {
    const f = def?.fields.find(x => x.key === k);
    if (f?.type === "datetime-local" && v) return [k, new Date(v).toISOString()];
    if (f?.type === "number" && v !== "" && v != null) return [k, Number(v)];
    return [k, v];
  }));
}
