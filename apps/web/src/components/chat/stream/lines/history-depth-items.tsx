import type { HistoryDays } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { CheckIcon } from "@avazal/ui/components/icons/menu-icons";
import { DropdownMenuItem } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { HISTORY_OPTIONS } from "@/chat/messages/history/history-depth";
import { useWorkspaceActions } from "@/chat/workspace/use-workspace-actions";

export function HistoryDepthItems({
  historyDays,
  workspaceId,
}: {
  readonly historyDays: HistoryDays;
  readonly workspaceId: ChatWorkspaceId;
}) {
  const { setHistory } = useWorkspaceActions();
  return HISTORY_OPTIONS.map((option) => (
    <DropdownMenuItem
      key={option.label}
      onClick={() => setHistory({ workspaceId, historyDays: option.days })}
    >
      <span className="flex-1">{option.label}</span>
      {option.days === historyDays ? <CheckIcon className={MENU_ICON} /> : null}
    </DropdownMenuItem>
  ));
}
