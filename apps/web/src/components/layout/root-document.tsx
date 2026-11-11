import { Providers } from "@avazal/ui/components/providers/providers";
import { usePaneScope } from "@avazal/ui/lib/state/pane-scope";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DesktopWindowTheme } from "@/components/layout/desktop-window-theme";
import { ThemeShortcut } from "@/components/layout/theme-shortcut";

export function RootDocument({ children }: { readonly children: ReactNode }) {
  /* A split pane renders the route tree again inside the page it already has. */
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
          <ThemeShortcut />
          <DesktopWindowTheme />
          {children}
        </Providers>
        <Scripts />
      </body>
    </html>
  );
}
