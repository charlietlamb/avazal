import { Providers } from "@avazal/ui/components/providers/providers";
import { HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DesktopWindowTheme } from "@/components/layout/desktop-window-theme";
import { ThemeShortcut } from "@/components/layout/theme-shortcut";

export function RootDocument({ children }: { readonly children: ReactNode }) {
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
