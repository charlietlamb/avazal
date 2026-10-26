import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { FLOATING_MENU, MENU_ITEM } from "@/components/mail/floating-menu";
import { MoreIcon } from "@/components/mail/nav-icons";
import { useOpenTabs } from "@/tabs/tab-store";
import type { TabActions } from "@/tabs/use-tab-actions";

export function ChatTabMenu({ actions }: { readonly actions: TabActions }) {
  const tabs = useOpenTabs();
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
          disabled={tabs.length < 2}
          onClick={actions.closeOthers}
        >
          Close other tabs
        </DropdownMenuItem>
        <DropdownMenuItem
          className={MENU_ITEM}
          disabled={tabs.length === 0}
          onClick={actions.closeAll}
        >
          Close all tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
