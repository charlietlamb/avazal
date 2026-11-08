import {
  paintThemeAttribute,
  THEME_CLASSES,
  THEME_IDS,
} from "@avazal/ui/lib/theme/themes";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { type ComponentProps, useLayoutEffect } from "react";

function ThemeAttribute() {
  const { resolvedTheme } = useTheme();
  useLayoutEffect(() => paintThemeAttribute(resolvedTheme), [resolvedTheme]);
  return null;
}

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      disableTransitionOnChange
      enableSystem
      themes={THEME_IDS}
      value={THEME_CLASSES}
      {...props}
    >
      <ThemeAttribute />
      {children}
    </NextThemesProvider>
  );
}
