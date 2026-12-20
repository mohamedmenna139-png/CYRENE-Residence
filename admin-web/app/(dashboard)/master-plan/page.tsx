"use client";
import Link from "next/link";
import { useControl } from "@/hooks/useControl";
import { fmtNumber, useT } from "@/lib/ui";
import { ErrorState, Loading, PageHeader, Empty } from "@/components/ui/kit";
import { UnitDirectory, groupUnits } from "@/components/data/Units";

/** Building directory: blocks → buildings → units, from registered unit records only (no invented map coordinates). */
export default function MasterPlanPage() {
  const { t, ar } = useT();
  const q = useControl("units");
  const rows = q.data?.rows ?? [];
  const groups = groupUnits(rows, t("غير محدد", "Not set"));
  const owned = rows.filter(r => r.ownerId).length;
  return (
    <>
      <PageHeader title={t("دليل المباني", "Building directory")} description={t("الوحدات مرتبة حسب البلوك والمبنى كما هي مسجلة. الوحدات ذات الإطار المنقط ليس لها مالك حالي.", "Units arranged by block and building as registered. Units with a dashed outline have no current owner.")}
        actions={<Link className="btn" href="/units">{t("إدارة الوحدات", "Manage units")}</Link>} />
      {q.isLoading ? <div className="panel"><Loading /></div> : q.isError ? <div className="panel"><ErrorState error={q.error} retry={() => q.refetch()} /></div> : !rows.length ? <div className="panel"><Empty title={t("لا توجد وحدات مسجلة", "No units registered")} action={<Link className="btn btn-primary" href="/units?new=1">{t("إضافة وحدة", "Add unit")}</Link>} /></div> : <>
        <div className="ledger mb-5" style={{ "--cols": 4 } as React.CSSProperties}>
          <div><span className="caption">{t("البلوكات", "Blocks")}</span><span className="figure">{fmtNumber(groups.length, ar)}</span></div>
          <div><span className="caption">{t("المباني", "Buildings")}</span><span className="figure">{fmtNumber(groups.reduce((a, g) => a + g.buildings.length, 0), ar)}</span></div>
          <div><span className="caption">{t("وحدات مملوكة", "Owned units")}</span><span className="figure">{fmtNumber(owned, ar)}</span></div>
          <div><span className="caption">{t("بدون مالك", "Without owner")}</span><span className="figure">{fmtNumber(rows.length - owned, ar)}</span></div>
        </div>
        <UnitDirectory groups={groups} />
      </>}
    </>
  );
}
