import { useRouter } from "@tanstack/react-router";
import { type MouseEvent, useCallback } from "react";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import { isPlainClick } from "@/lib/input/plain-click";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, itemPaneOpen, openItemPane } from "@/panes/pane-store";
import type { ItemLinkTarget } from "@/tasks/links/item-links";

export interface ItemPaneTarget extends ItemLinkTarget {
  readonly workspace?: string;
}

export function useOpenItem() {
  const router = useRouter();
  return useCallback(
    (
      target: ItemPaneTarget,
      origin: Element | null = document.activeElement
    ) => {
      if (!hasPaneGrid()) {
        return false;
      }
      const { href } = router.buildLocation({
        to: "/chat",
        search: (prev: ChatSearchInput) =>
          validateChatSearch({
            workspace: target.workspace ?? prev.workspace,
            conversation: target.conversationId,
            item: taskItemParam(target),
          }),
      } as unknown as Parameters<typeof router.buildLocation>[0]);
      const open = () => openItemPane(href, origin);
      if (itemPaneOpen()) {
        open();
      } else {
        animateLayout(open);
      }
      return true;
    },
    [router]
  );
}

export function useOpenItemOnClick() {
  const openItem = useOpenItem();
  return (target: ItemPaneTarget) => (event: MouseEvent<HTMLElement>) => {
    if (isPlainClick(event) && openItem(target, event.currentTarget)) {
      event.preventDefault();
    }
  };
}
