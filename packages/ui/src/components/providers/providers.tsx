import type { ReactNode } from "react";
import { TooltipProvider } from "../overlays/tooltip";
import { PanelToaster } from "../toast/sonner";
import { ThemeProvider } from "./theme-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <TooltipProvider>{children}</TooltipProvider>
      <PanelToaster />
    </ThemeProvider>
  );
}
