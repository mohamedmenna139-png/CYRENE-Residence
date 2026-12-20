"use client";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmtMonth, fmtNumber, useT } from "@/lib/ui";
import { Empty } from "./kit";

const C1 = "rgb(var(--chart-1))", C2 = "rgb(var(--chart-2))";

/** Ranked magnitudes as labelled bars: one hue, value printed, hover via native title. */
export function BarList({ items, href, format, emptyTitle }: { items: { name: string; value: number; label?: string }[]; href?: (name: string) => string; format?: (v: number) => string; emptyTitle?: string }) {
  const { ar, t } = useT();
  if (!items.length || items.every(i => !i.value)) return <Empty title={emptyTitle ?? t("لا توجد بيانات في هذه الفترة", "No data for this period")} />;
  const max = Math.max(...items.map(i => i.value), 1);
  return (
    <div className="barlist">
      {items.map(i => {
        const name = i.label ?? i.name;
        const value = format ? format(i.value) : fmtNumber(i.value, ar);
        return [
          href ? <Link key={i.name + "n"} href={href(i.name)} className="truncate">{name}</Link> : <span key={i.name + "n"} className="truncate" title={name}>{name}</span>,
          <div key={i.name + "b"} className="bar-track" title={`${name}: ${value}`}><i style={{ width: `${(i.value / max) * 100}%` }} /></div>,
          <b key={i.name + "v"} className="num text-end">{value}</b>,
        ];
      })}
    </div>
  );
}

/** Monthly totals vs completed — one axis, two series, legend and tooltip. */
export function MonthBars({ data, a, b }: { data: { month: string; a: number; b?: number }[]; a: string; b?: string }) {
  const { ar } = useT();
  const rows = data.map(d => ({ ...d, label: fmtMonth(d.month, ar) }));
  return (
    <div>
      <div className="flex gap-4 text-[12.5px] subtle mb-2" aria-hidden>
        <span><i className="legend-dot" style={{ background: C1 }} />{a}</span>
        {b && <span><i className="legend-dot" style={{ background: C2 }} />{b}</span>}
      </div>
      <div style={{ height: 220 }} dir="ltr">
        <ResponsiveContainer>
          <BarChart data={ar ? [...rows].reverse() : rows} barGap={2} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 12 }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 12 }} orientation={ar ? "right" : "left"} />
            <Tooltip cursor={{ fill: "rgb(var(--line) / .4)" }} content={({ active, payload, label }) => active && payload?.length ? (
              <div className="chart-tip" dir={ar ? "rtl" : "ltr"}><b className="block mb-1">{label}</b>{payload.map(p => <div key={String(p.dataKey)}><i className="legend-dot" style={{ background: String(p.color) }} />{p.dataKey === "a" ? a : b}: <b className="num">{fmtNumber(p.value, ar)}</b></div>)}</div>
            ) : null} />
            <Bar dataKey="a" fill={C1} radius={[4, 4, 0, 0]} maxBarSize={28} />
            {b && <Bar dataKey="b" fill={C2} radius={[4, 4, 0, 0]} maxBarSize={28} />}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
