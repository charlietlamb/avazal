import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { useNavigate } from "@tanstack/react-router";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import type { CommandId } from "@/mail/keymap";
import { type MailTarget, patchSearch } from "@/mail/mail-navigation";
import { SCHEDULED_VIEW } from "@/mail/mail-view";
import { useMailUiDispatch } from "@/mail/use-mail-ui";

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
  const close = () => dispatch({ type: "overlay", overlay: "none" });
  const local: Partial<Record<CommandId, () => void>> = {
    "help.toggle": () => dispatch({ type: "toggleOverlay", overlay: "help" }),
    "menu.toggle": () => dispatch({ type: "toggleOverlay", overlay: "menu" }),
    "help.close": close,
    "menu.close": close,
    "sidebar.toggle": toggleSidebar,
    "theme.toggle": toggleTheme,
  };
  return (id) => {
    const target = INBOX_TARGETS[id];
    if (target) {
      navigate({ to: "/inbox", search: patchSearch(target)({}) });
      return;
    }
    local[id]?.();
  };
}
