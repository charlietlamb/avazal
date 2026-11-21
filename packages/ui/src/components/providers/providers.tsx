import type { ReactNode } from "react";
import { TooltipProvider } from "../overlays/tooltip";
import { Toaster } from "../toast/sonner";
import { ThemeProvider } from "./theme-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster />
    </ThemeProvider>
  );
}
