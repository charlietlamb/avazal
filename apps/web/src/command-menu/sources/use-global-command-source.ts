import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { useNavigate } from "@tanstack/react-router";
import { useSpaceSearch } from "@/chat/view/use-chat-home";
import { openCommandMenuPage } from "@/command-menu/command-menu-state";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import {
  type GlobalPath,
  globalCommandGroups,
} from "@/command-menu/sources/global-commands";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

export function useGlobalCommandSource() {
  const navigate = useNavigate();
  const mod = useMetaKeyLabel();
  const { toggle } = useToggleTheme();
  const spaceSearch = useSpaceSearch();
  const features = useWorkspaceFeatures();
  const go = (to: GlobalPath) => {
    navigate({
      to,
      search: to === WORKSPACE_PATHS.chat ? spaceSearch("chat") : undefined,
    }).catch(() => undefined);
  };
  useCommandSource({
    scope: "global",
    build: () =>
      globalCommandGroups({
        features,
        go,
        mod,
        selectTheme: () => openCommandMenuPage("theme"),
        toggleTheme: toggle,
      }),
  });
}
