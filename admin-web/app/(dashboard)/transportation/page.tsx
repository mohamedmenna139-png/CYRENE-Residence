"use client";
import { useControl } from "@/hooks/useControl";
import { useT } from "@/lib/ui";
import { DataTable } from "@/components/ui/DataTable";
import { ErrorState, Loading, Panel } from "@/components/ui/kit";
import { ResidentLiveDesk } from "@/components/management/ResidentLiveDesk";

/** Schedule publishing (resident-live content) plus the bus routes registered in the system. No seat booking or fleet tracking exists. */
export default function TransportationPage() {
  const { t } = useT();
  const routes = useControl("transportation");
  const describe = (s: unknown) => (s == null ? "—" : typeof s === "string" ? s : Array.isArray(s) ? s.map(x => (typeof x === "string" ? x : Object.values(x as object).join(" "))).join("، ") : Object.entries(s as object).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`).join(" · "));
  return (
    <>
      <ResidentLiveDesk transportOnly />
      <div className="mt-5">
        <Panel flush title={t("المسارات المسجلة", "Registered routes")}>
          {routes.isLoading ? <Loading rows={3} /> : routes.isError ? <ErrorState error={routes.error} retry={() => routes.refetch()} /> : (
            <DataTable rows={routes.data?.rows ?? []} empty={{ title: t("لا توجد مسارات مسجلة", "No routes registered") }} columns={[
              { key: "name", header: t("المسار", "Route"), render: r => <span className="cell-main">{r.name}</span> },
              { key: "schedule", header: t("المواعيد", "Schedule"), sortable: false, render: r => <span className="text-[13px]">{describe(r.schedule)}</span> },
            ]} />
          )}
        </Panel>
      </div>
    </>
  );
}
