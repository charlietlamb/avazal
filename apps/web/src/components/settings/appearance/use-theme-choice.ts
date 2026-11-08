import {
  paintTheme,
  type ThemeChoice,
  themeById,
} from "@avazal/ui/lib/theme/themes";
import { useTheme } from "next-themes";
import { useRef, useSyncExternalStore } from "react";

const subscribe = () => () => undefined;
const client = () => true;
const server = () => false;

export function useThemeChoice() {
  const { resolvedTheme, setTheme, systemTheme, theme } = useTheme();
  const hydrated = useSyncExternalStore(subscribe, client, server);
  const choice =
    hydrated && themeById(theme) ? (theme as ThemeChoice) : "system";
  const painted = (next: ThemeChoice) =>
    next === "system" ? systemTheme : next;
  const committed = useRef<string | undefined>(undefined);
  return {
    choice,
    select: (next: ThemeChoice) => {
      committed.current = painted(next);
      paintTheme(committed.current);
      setTheme(next);
    },
    preview: (next: ThemeChoice) => paintTheme(painted(next)),
    endPreview: () => paintTheme(committed.current ?? resolvedTheme),
  };
}
