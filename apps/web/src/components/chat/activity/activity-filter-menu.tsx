import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { FunnelSimpleIcon } from "@phosphor-icons/react";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/view/chat-view";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import { ChoiceItem } from "@/components/chat/search/filters/choice-item";

const LABEL: Record<ShownActivityTab, string> = {
  unread: "Unread",
  dms: "Direct messages",
  all: "All conversations",
};

export function ActivityFilterMenu({
  active,
}: {
  readonly active: ShownActivityTab;
}) {
  const navigate = useChatNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Show ${LABEL[active].toLowerCase()}`}
        className={cn(
          iconButtonVariants({ size: "lg", variant: "toolbar" }),
          active !== "unread" && "text-ink"
        )}
        data-activity-filter={active}
      >
        <FunnelSimpleIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-50">
        {ACTIVITY_TABS.map((tab) => (
          <ChoiceItem
            checked={tab === active}
            key={tab}
            label={LABEL[tab]}
            onPick={() => navigate(patchChatSearch({ kind: "activity", tab }))}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
