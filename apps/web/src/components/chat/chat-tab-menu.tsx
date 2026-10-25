import type { ConversationId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/chat-view";
import { FLOATING_MENU, MENU_ITEM } from "@/components/mail/floating-menu";
import { MoreIcon } from "@/components/mail/nav-icons";

export function ChatTabMenu({
  activeId,
  onClose,
  tabs,
}: {
  readonly activeId: ConversationId | null;
  readonly onClose: (id: ConversationId) => void;
  readonly tabs: readonly ConversationId[];
}) {
  const navigate = useNavigate();
  const others = tabs.filter((id) => id !== activeId);
  const closeAll = () => {
    for (const id of tabs) {
      onClose(id);
    }
    if (activeId !== null) {
      navigate({
        to: ".",
        search: patchChatSearch({ kind: "activity", tab: "all" }),
      }).catch(() => undefined);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label="More"
            className="text-icon"
            size="mail-icon"
            variant="ghost"
          />
        }
      >
        <MoreIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-48", FLOATING_MENU)}>
        <DropdownMenuItem
          className={MENU_ITEM}
          disabled={others.length === 0}
          onClick={() => {
            for (const id of others) {
              onClose(id);
            }
          }}
        >
          Close other tabs
        </DropdownMenuItem>
        <DropdownMenuItem
          className={MENU_ITEM}
          disabled={tabs.length === 0}
          onClick={closeAll}
        >
          Close all tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
