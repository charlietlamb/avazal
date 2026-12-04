import { useRouter } from "@tanstack/react-router";
import { type MouseEvent, useCallback } from "react";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import { isPlainClick } from "@/lib/input/plain-click";
import { hasPaneGrid, openItemPane } from "@/panes/pane-store";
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
        to: "/w/chat",
        search: (prev: ChatSearchInput) =>
          validateChatSearch({
            workspace: target.workspace ?? prev.workspace,
            conversation: target.conversationId,
            item: taskItemParam(target),
          }),
      } as unknown as Parameters<typeof router.buildLocation>[0]);
      openItemPane(href, origin).catch(() => undefined);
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
