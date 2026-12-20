"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowDownUp, ChevronLeft, ChevronRight } from "lucide-react";
import { cx, useT } from "@/lib/ui";
import { Empty } from "./kit";

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  /** Value used for sorting and searching; defaults to row[key]. */
  value?: (row: T) => unknown;
  sortable?: boolean;
  num?: boolean;
  className?: string;
};

type Props<T> = {
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (row: T) => void;
  pageSize?: number;
  empty?: { title: string; body?: string; action?: ReactNode };
  rowKey?: (row: T) => string;
  initialSort?: { key: string; dir: 1 | -1 };
};

export function DataTable<T extends Record<string, any>>({ rows, columns, onRowClick, pageSize = 25, empty, rowKey, initialSort }: Props<T>) {
  const { t, ar } = useT();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(initialSort ?? null);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [rows.length]);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find(c => c.key === sort.key);
    const get = (r: T) => (col?.value ? col.value(r) : r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      if (typeof x === "number" && typeof y === "number") return (x - y) * sort.dir;
      const dx = typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? +new Date(x) : NaN, dy = typeof y === "string" && /^\d{4}-\d{2}-\d{2}/.test(y) ? +new Date(y) : NaN;
      if (Number.isFinite(dx) && Number.isFinite(dy)) return (dx - dy) * sort.dir;
      return String(x).localeCompare(String(y), ar ? "ar" : "en", { numeric: true }) * sort.dir;
    });
  }, [rows, sort, columns, ar]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const visible = sorted.slice(page * pageSize, (page + 1) * pageSize);
  if (!rows.length) return <Empty title={empty?.title ?? t("لا توجد سجلات", "No records yet")} action={empty?.action}>{empty?.body}</Empty>;
  const Prev = ar ? ChevronRight : ChevronLeft, Next = ar ? ChevronLeft : ChevronRight;
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {columns.map(c => (
                <th key={c.key} className={cx(c.num && "num", c.className)} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                  {c.sortable === false ? c.header : (
                    <button onClick={() => setSort(s => (s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 }))}>
                      {c.header}<ArrowDownUp size={12} aria-hidden className="opacity-50" />
                    </button>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={rowKey ? rowKey(r) : r.id ?? i} className={onRowClick ? "clickable" : undefined} onClick={onRowClick ? () => onRowClick(r) : undefined}
                tabIndex={onRowClick ? 0 : undefined} onKeyDown={onRowClick ? e => { if (e.key === "Enter") onRowClick(r); } : undefined}>
                {columns.map(c => <td key={c.key} className={cx(c.num && "num", c.className)}>{c.render ? c.render(r) : r[c.key] ?? "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="table-foot no-print">
        <span className="num">{t(`${rows.length} سجل`, `${rows.length} records`)}</span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <button className="btn btn-sm" disabled={page === 0} onClick={() => setPage(p => p - 1)} aria-label={t("السابق", "Previous")}><Prev aria-hidden /></button>
            <span className="num">{page + 1} / {pages}</span>
            <button className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)} aria-label={t("التالي", "Next")}><Next aria-hidden /></button>
          </div>
        )}
      </div>
    </>
  );
}

/** Case-insensitive search across the given fields. */
export function matches(row: Record<string, any>, needle: string, keys: string[]) {
  const n = needle.trim().toLowerCase();
  if (!n) return true;
  return keys.some(k => String(row[k] ?? "").toLowerCase().includes(n));
}
