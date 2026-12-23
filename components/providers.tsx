"use client";

import { Suspense, useState } from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { I18nRuntime } from "@/components/common/i18n-runtime";
import { RouteProgress } from "@/components/layout/route-progress";

export function Providers({ children }: { children: React.ReactNode }) {
  // The server's data (lib/api); the demo store doesn't use it, so in demo mode nothing is ever fetched.
  const [queries] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true } } }));
  return (
    <QueryClientProvider client={queries}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <TooltipProvider>
          <Suspense>
            <RouteProgress />
          </Suspense>
          {children}
          <Toaster richColors position="top-right" />
          <I18nRuntime />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
