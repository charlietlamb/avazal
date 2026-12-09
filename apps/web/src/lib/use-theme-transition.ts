import { type ThemeChoice, themeMode } from "@avazal/ui/lib/theme/themes";
import { useTheme } from "next-themes";
import { useThemeChoice } from "@/components/settings/appearance/use-theme-choice";

const instant = () =>
  document.startViewTransition === undefined ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useThemeTransition() {
  const { resolvedTheme } = useTheme();
  const { choice, select } = useThemeChoice();
  const change = (next: ThemeChoice) => {
    if (instant()) {
      select(next);
      return;
    }
    document.startViewTransition(() => select(next));
  };
  return {
    choice,
    change,
    toggle: () =>
      change(themeMode(resolvedTheme) === "dark" ? "light" : "dark"),
  };
}
