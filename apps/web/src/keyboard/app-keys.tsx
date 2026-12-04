import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { keyToken } from "@avazal/ui/lib/keyboard/key-chord";
import {
  enterLatest,
  undoLatest,
} from "@avazal/ui/lib/notifications/panel-toasts";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { useSpaceSearch } from "@/chat/view/use-chat-home";
import { toggleCommandMenu } from "@/command-menu/command-menu-state";
import { shownTiles } from "@/components/shell/rail/rail-spaces";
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
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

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
  | "area.prev"
  | "undo";

const APP_COMMANDS: readonly AppCommandId[] = [
  "menu.toggle",
  "undo",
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

const USES_ENTER = `${DIALOG}, a[href], button, input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"], [role="menuitem"], [role="option"], [role="tab"], [role="checkbox"], [role="gridcell"], [role="row"]`;

const ownsEnter = (event: KeyboardEvent) =>
  handledElsewhere(event) ||
  (event.target instanceof Element &&
    event.target.closest(USES_ENTER) !== null);

const TOAST_KEYS = { enter: enterLatest } as const;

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
    shownTiles(features).find((space) => space.id === SPACE_COMMANDS[id]);

  const run = (id: AppCommandId): boolean => {
    switch (id) {
      case "menu.toggle":
        toggleCommandMenu();
        return true;
      case "help.toggle":
        return go(WORKSPACE_PATHS.keyboard);
      case "settings.open":
        return go(WORKSPACE_PATHS.settings);
      case "theme.toggle":
        toggleTheme();
        return true;
      case "input.focus":
        return togglePrimaryInput(document, focusedPaneCard() ?? document);
      case "area.next":
        return stepFocusArea(document, 1);
      case "area.prev":
        return stepFocusArea(document, -1);
      case "undo":
        return undoLatest();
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

  useKeymap(TOAST_KEYS, { anyPane: true, ignore: ownsEnter });

  const onMenuCommand = useEffectEvent((id: string) => {
    if (isAppCommand(id)) {
      run(id);
    }
  });
  useEffect(() => {
    const unsubscribe = desktop?.on("command", onMenuCommand);
    return () => unsubscribe?.();
  }, []);

  return null;
}
