import { useNavigate, useRouterState } from "@tanstack/react-router";
import { closeCommandMenu } from "@/command-menu/command-menu-state";
import { closeShortcutsSheet } from "@/keyboard/shortcuts-sheet-state";
import type { CommandId } from "@/mail/commands/keymap";
import { type MailTarget, patchSearch } from "@/mail/state/mail-navigation";
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";
import { stepTab } from "@/tabs/bar/tab-list";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { openTabs } from "@/tabs/store/tab-store";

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
  const openTab = useOpenTab();
  const onCalendar = useRouterState({
    select: (state) => state.location.pathname === "/calendar",
  });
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
    "help.close": closeShortcutsSheet,
    "menu.close": closeCommandMenu,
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
