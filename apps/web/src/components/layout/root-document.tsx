import { Providers } from "@avazal/ui/components/providers/providers";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DesktopWindowTheme } from "@/components/layout/desktop-window-theme";

export function RootDocument({ children }: { readonly children: ReactNode }) {
  if (usePaneScope().inPane) {
    return children;
  }
  return (
    <html className="antialiased" lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <Providers>
          <DesktopWindowTheme />
          {children}
        </Providers>
        <Scripts />
      </body>
    </html>
  );
}
