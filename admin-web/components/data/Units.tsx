"use client";
import Link from "next/link";
import { Building2 } from "lucide-react";
import type { Row } from "@/hooks/useControl";
import { place, useT } from "@/lib/ui";
import { Panel } from "@/components/ui/kit";

/** Groups units by block then building so the directory reads the way the compound is laid out on the ground. */
export function groupUnits(rows: Row[], none: string) {
  const blocks = new Map<string, Map<string, Row[]>>();
  for (const r of rows) {
    const b = r.block || none, g = r.building || none;
    if (!blocks.has(b)) blocks.set(b, new Map());
    const m = blocks.get(b)!;
    m.set(g, [...(m.get(g) ?? []), r]);
  }
  return [...blocks.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([block, m]) => ({ block, buildings: [...m.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([building, units]) => ({ building, units: [...units].sort((x, y) => String(x.number).localeCompare(String(y.number), undefined, { numeric: true })) })) }));
}

export function UnitDirectory({ groups }: { groups: ReturnType<typeof groupUnits> }) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-5">
      {groups.map(g => (
        <Panel key={g.block} title={<span>{place(t("بلوك ", "Block "), g.block)}</span>} description={t(`${g.buildings.reduce((a, b) => a + b.units.length, 0)} وحدة`, `${g.buildings.reduce((a, b) => a + b.units.length, 0)} units`)}>
          <div className="flex flex-col gap-4">
            {g.buildings.map(b => (
              <div key={b.building} className="grid gap-3 md:grid-cols-[160px_1fr] items-start">
                <div className="flex items-center gap-2 text-[13px] font-semibold pt-2"><Building2 size={15} aria-hidden className="text-gold-ink" />{place(t("مبنى ", "Building "), b.building)}<span className="subtle font-normal">· {b.units.length}</span></div>
                <div className="flex flex-wrap gap-2">
                  {b.units.map(u => (
                    <Link key={u.id} href={`/units/${u.id}`} title={u.ownerName ?? t("بدون مالك", "Without owner")}
                      className={`min-w-[112px] rounded-lg border px-3 py-2 text-[13px] transition-colors hover:border-gold ${u.ownerId ? "border-line bg-surface" : "border-dashed border-line bg-surface-2"}`}>
                      <span className="block font-semibold num">{u.number}</span>
                      <span className={`block truncate max-w-[150px] text-[12px] ${u.ownerId ? "text-muted" : "text-warn"}`}>{u.ownerName ?? t("بدون مالك", "Without owner")}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ))}
    </div>
  );
}
