"use client";
import { useEffect, useState } from "react";

/** Reads ?name=value once on mount (avoids useSearchParams' Suspense requirement) and clears it from the URL. */
export function useQueryFlag(name: string) {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    const v = url.searchParams.get(name);
    if (v !== null) {
      setValue(v);
      url.searchParams.delete(name);
      window.history.replaceState(null, "", url.pathname + (url.search || "") + url.hash);
    }
  }, [name]);
  return [value, setValue] as const;
}
