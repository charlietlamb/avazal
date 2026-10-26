import { Button } from "@avazal/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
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
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          disabled={tabs.length < 2}
          onClick={actions.closeOthers}
        >
          Close other tabs
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={tabs.length === 0}
          onClick={actions.closeAll}
        >
          Close all tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
