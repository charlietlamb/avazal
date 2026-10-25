import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  closeCommandMenu,
  toggleCommandMenu,
} from "@/command-menu/command-menu-state";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import type { CommandId } from "@/mail/keymap";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { SCHEDULED_VIEW } from "@/mail/mail-view";
import { stepTab } from "@/mail/thread-tabs";
import { useMailUiDispatch } from "@/mail/use-mail-ui";
import { useOpenTab } from "@/mail/use-open-tab";
import { openTabs } from "@/mail/use-thread-tabs";

const INBOX_TARGETS: Partial<Record<CommandId, MailTarget>> = {
  "compose.open": { compose: "new" },
  "go.inbox": { tab: "needs_reply" },
  "go.waiting": { tab: "waiting" },
  "go.updates": { tab: "updates" },
  "go.other": { tab: "other" },
  "go.drafts": { folder: "drafts" },
  "go.scheduled": SCHEDULED_VIEW,
};

export function useSettingsCommands(): (id: CommandId) => void {
  const navigate = useNavigate();
  const dispatch = useMailUiDispatch();
  const { toggleSidebar } = useSidebar();
  const { toggle: toggleTheme } = useToggleTheme();
  const openTab = useOpenTab();
  const onCalendar = useRouterState({
    select: (state) => state.location.pathname === "/calendar",
  });
  const close = () => dispatch({ type: "overlay", overlay: "none" });
  const switchTab = (delta: 1 | -1) => {
    if (!onCalendar) {
      return;
    }
    const next = stepTab(openTabs(), "calendar", delta);
    if (next !== undefined) {
      openTab(next);
    }
  };
  const local: Partial<Record<CommandId, () => void>> = {
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    "menu.toggle": toggleCommandMenu,
    "help.close": close,
    "menu.close": closeCommandMenu,
    "sidebar.toggle": toggleSidebar,
    "theme.toggle": toggleTheme,
    "tab.next": () => switchTab(1),
    "tab.prev": () => switchTab(-1),
  };
  return (id) => {
    const target = INBOX_TARGETS[id];
    if (target) {
      navigate({ to: "/", search: patchSearch(target)({}) });
      return;
    }
    local[id]?.();
  };
}
