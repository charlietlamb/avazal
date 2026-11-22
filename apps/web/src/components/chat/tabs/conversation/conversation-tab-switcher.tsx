import type { Conversation } from "@avazal/schema/chat/chat";
import { ChevronIcon } from "@avazal/ui/components/icons/menu-icons";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { panelKey } from "@/chat/channels/conversation-tabs";
import { panelSearch } from "@/chat/search/chat-search-patches";
import { useTabWarmup } from "@/chat/tabs/use-tab-warmup";
import type { ConversationPanel } from "@/chat/view/chat-view";
import { useConversationTabs } from "@/components/chat/tabs/conversation/use-conversation-tabs";
import { TAB_ICONS } from "@/components/chat/tabs/tab-icons";

export function ConversationTabSwitcher({
  conversation,
  panel,
}: {
  readonly conversation: Conversation;
  readonly panel: ConversationPanel;
}) {
  const tabs = useConversationTabs(conversation);
  const navigate = useNavigate();
  const warm = useTabWarmup(conversation.id);
  const active = panelKey(panel);
  const current = tabs.find((tab) => tab.key === active) ?? tabs[0];
  return (
    <>
      <span aria-hidden="true" className="shrink-0 text-ink-ghost">
        /
      </span>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={
            <button
              aria-label={`Conversation tab: ${current?.label ?? ""}`}
              className="flex h-6 min-w-0 shrink items-center gap-1 rounded-[5px] bg-alpha-4 pr-1.5 pl-2 font-medium text-ink-secondary text-label leading-4 outline-none transition-surface hover:text-ink focus-visible:ring-1 focus-visible:ring-ink-muted data-popup-open:text-ink"
              data-tab-switcher=""
              type="button"
            />
          }
        >
          <span className="truncate">{current?.label}</span>
          <ChevronIcon className="size-2.5 shrink-0 text-ink-faint" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          {tabs.map((tab) => {
            const TabIcon = TAB_ICONS[tab.panel.kind];
            return (
              <DropdownMenuCheckboxItem
                checked={tab.key === active}
                key={tab.key}
                onCheckedChange={() =>
                  navigate({ to: ".", search: panelSearch(tab.panel) }).catch(
                    () => undefined
                  )
                }
                onFocus={() => warm(tab.panel)}
                onPointerEnter={() => warm(tab.panel)}
              >
                <TabIcon aria-hidden="true" />
                <span className="flex-1 truncate">{tab.label}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
