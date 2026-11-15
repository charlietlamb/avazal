import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { useNavigate } from "@tanstack/react-router";
import { openCommandMenuPage } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import {
  type GlobalPath,
  globalCommandGroups,
} from "@/command-menu/sources/global-commands";
import { toggleShortcutsSheet } from "@/keyboard/shortcuts-sheet-state";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export function useGlobalCommandSource() {
  const navigate = useNavigate();
  const mod = useMetaKeyLabel();
  const { toggle } = useToggleTheme();
  const go = (to: GlobalPath) => {
    navigate({ to }).catch(() => undefined);
  };
  useCommandSource({
    scope: "global",
    build: () =>
      globalCommandGroups({
        go,
        mod,
        openShortcuts: toggleShortcutsSheet,
        selectTheme: () => openCommandMenuPage("theme"),
        toggleTheme: toggle,
      }),
  });
}
