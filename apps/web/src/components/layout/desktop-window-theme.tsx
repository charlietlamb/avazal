import { customThemeById } from "@avazal/ui/lib/theme/themes";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";

export function DesktopWindowTheme() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const theme = customThemeById(resolvedTheme);
    desktop
      ?.invoke(
        "setWindowTheme",
        theme ? { background: theme.swatch.ground, mode: theme.mode } : null
      )
      .catch(() => undefined);
  }, [resolvedTheme]);
  return null;
}
