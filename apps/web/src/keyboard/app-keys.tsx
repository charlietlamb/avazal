import { keyToken } from "@avazal/ui/lib/keyboard/key-chord";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { useSpaceSearch } from "@/chat/view/use-chat-home";
import { toggleCommandMenu } from "@/command-menu/command-menu-state";
import { RAIL_TILES } from "@/components/shell/rail/rail-spaces";
import { stepFocusArea } from "@/keyboard/focus-areas";
import { isSingleKey } from "@/keyboard/keybindings";
import { useSyncKeyboard } from "@/keyboard/keyboard-store";
import {
  type CommandHandlers,
  useCommandKeys,
} from "@/keyboard/use-command-keys";
import { desktop } from "@/lib/desktop/desktop";
import { handledElsewhere } from "@/lib/input/owns-its-keys";
import { togglePrimaryInput } from "@/lib/input/primary-input";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { focusedPaneCard } from "@/panes/pane-store";
import {
  appShown,
  useWorkspaceFeatures,
} from "@/workspace-features/use-workspace-features";

const SPACE_COMMANDS = {
  "go.chat": "chat",
  "go.notifications": "notifications",
  "go.calendar": "calendar",
  "go.mail": "mail",
  "go.files": "files",
  "go.agents": "agents",
} as const;

type AppCommandId =
  | keyof typeof SPACE_COMMANDS
  | "menu.toggle"
  | "help.toggle"
  | "settings.open"
  | "theme.toggle"
  | "input.focus"
  | "area.next"
  | "area.prev";

const APP_COMMANDS: readonly AppCommandId[] = [
  "menu.toggle",
  "help.toggle",
  "settings.open",
  "theme.toggle",
  "input.focus",
  "area.next",
  "area.prev",
  ...(Object.keys(SPACE_COMMANDS) as (keyof typeof SPACE_COMMANDS)[]),
];

const isAppCommand = (id: string): id is AppCommandId =>
  (APP_COMMANDS as readonly string[]).includes(id);

const DIALOG = '[role="dialog"]';

const blocked = (event: KeyboardEvent) =>
  handledElsewhere(event) ||
  (isSingleKey(keyToken(event)) &&
    event.target instanceof Element &&
    event.target.closest(DIALOG) !== null);

export function AppKeys(): null {
  const router = useRouter();
  const { toggle: toggleTheme } = useToggleTheme();
  const spaceSearch = useSpaceSearch();
  const features = useWorkspaceFeatures();
  useSyncKeyboard();

  const go = (to: string, search?: object) => {
    router.navigate({ to, search }).catch(() => undefined);
    return true;
  };

  const spaceOf = (id: keyof typeof SPACE_COMMANDS) =>
    RAIL_TILES.find(
      (space) => space.id === SPACE_COMMANDS[id] && appShown(features, space.id)
    );

  const run = (id: AppCommandId): boolean => {
    switch (id) {
      case "menu.toggle":
        toggleCommandMenu();
        return true;
      case "help.toggle":
        return go("/settings/keyboard");
      case "settings.open":
        return go("/settings");
      case "theme.toggle":
        toggleTheme();
        return true;
      case "input.focus":
        return togglePrimaryInput(document, focusedPaneCard() ?? document);
      case "area.next":
        return stepFocusArea(document, 1);
      case "area.prev":
        return stepFocusArea(document, -1);
      default: {
        const space = spaceOf(id);
        return space !== undefined && go(space.to, spaceSearch(space.id));
      }
    }
  };

  useCommandKeys(
    Object.fromEntries(
      APP_COMMANDS.map((id) => [id, () => run(id)])
    ) as CommandHandlers,
    { anyPane: true, capture: true, ignore: blocked, stop: true }
  );

  const onMenuCommand = useEffectEvent((id: string) => {
    if (isAppCommand(id)) {
      run(id);
    }
  });
  useEffect(() => desktop?.on("command", onMenuCommand), []);

  return null;
}
