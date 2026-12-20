"use client";
import { PageHeader, ErrorState } from "@/components/ui/kit";
import { useT } from "@/lib/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  return (
    <>
      <PageHeader title={t("تعذر عرض الصفحة", "This page didn't load")} />
      <div className="panel"><ErrorState error={error} retry={reset} /></div>
    </>
  );
}
