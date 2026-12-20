"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/lib/i18n/LocaleProvider";
import { FeedbackProvider } from "@/components/ui/kit";

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } }));
  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <FeedbackProvider>{children}</FeedbackProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
