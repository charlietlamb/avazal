import { useTheme } from "next-themes";
import { useCallback } from "react";

export function useToggleTheme() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const toggle = useCallback(
    () => setTheme(dark ? "light" : "dark"),
    [dark, setTheme]
  );

  return { dark, toggle };
}
