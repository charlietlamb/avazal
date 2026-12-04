import {
  isPaneSummary,
  type ObjectSummary,
  type SummaryOf,
} from "@avazal/schema/refs/object-summary";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { validateChatSearch } from "@/chat/search/chat-search";
import { taskItemParam } from "@/chat/surfaces/task-item";
import type { ChatSearch, ChatSearchInput } from "@/chat/view/chat-view";
import {
  closestAt,
  isPlainClick,
  type PlainClickEvent,
} from "@/lib/input/plain-click";
import { openOutside } from "@/lib/links/open-outside";
import { withPane } from "@/objects/object-pane-search";
import { refOf, refQuery } from "@/objects/ref-queries";
import { useOpenObjectPane } from "@/objects/use-open-object-pane";
import { type ItemPaneTarget, useOpenItem } from "@/panes/use-open-item";

const conversationSearchOf = (summary: SummaryOf<"Conversation">) =>
  validateChatSearch({
    workspace: summary.workspaceId,
    conversation: summary.id,
    message: summary.message,
    thread: summary.thread,
  });

type ChatSearchUpdate = (prev: ChatSearchInput) => ChatSearch;

const surfaceSearch = (
  summary: SummaryOf<"List" | "File">
): ChatSearch | null => {
  const { conversationId, fileId, workspaceId } = summary;
  if (conversationId === null) {
    return null;
  }
  const base = { workspace: workspaceId, conversation: conversationId };
  if (summary._tag === "List") {
    return validateChatSearch({
      ...base,
      panel: `list:${fileId}`,
      item:
        summary.item === null
          ? undefined
          : taskItemParam({ fileId, itemId: summary.item }),
    });
  }
  if (summary.kind === "canvas") {
    return validateChatSearch({ ...base, panel: `canvas:${fileId}` });
  }
  return summary.messageId === null
    ? null
    : validateChatSearch({ ...base, message: summary.messageId });
};

export const chatSearchOf = (
  summary: ObjectSummary
): ChatSearchUpdate | null => {
  switch (summary._tag) {
    case "Conversation": {
      const search = conversationSearchOf(summary);
      return () => search;
    }
    case "List":
    case "File": {
      const search = surfaceSearch(summary);
      return search === null ? null : () => search;
    }
    case "Person":
      return (prev) =>
        validateChatSearch({
          ...(prev.workspace === summary.workspaceId
            ? prev
            : { workspace: summary.workspaceId }),
          profile: summary.memberId,
        });
    default:
      return null;
  }
};

export const itemTargetOf = (summary: ObjectSummary): ItemPaneTarget | null =>
  summary._tag === "List" &&
  summary.conversationId !== null &&
  summary.item !== null
    ? {
        conversationId: summary.conversationId,
        fileId: summary.fileId,
        itemId: summary.item,
        workspace: summary.workspaceId,
      }
    : null;

export function useOpenObjectLink() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const openPane = useOpenObjectPane();
  const openItem = useOpenItem();
  const openInApp = useCallback(
    (summary: ObjectSummary): boolean => {
      const item = itemTargetOf(summary);
      if (item !== null && openItem(item)) {
        return true;
      }
      const search = chatSearchOf(summary);
      if (search !== null) {
        navigate({ to: "/w/chat", search });
        return true;
      }
      if (!isPaneSummary(summary)) {
        return false;
      }
      if (!openPane(summary.id)) {
        navigate({ to: ".", search: withPane(summary.id) });
      }
      return true;
    },
    [navigate, openItem, openPane]
  );
  return useCallback(
    (url: string): boolean => {
      const ref = refOf(url);
      if (ref === null) {
        return false;
      }
      client
        .fetchQuery(refQuery(url, ref))
        .then((summary) => {
          if (summary === null || !openInApp(summary)) {
            openOutside(url);
          }
        })
        .catch(() => openOutside(url));
      return true;
    },
    [client, openInApp]
  );
}

type LinkClick = PlainClickEvent & { readonly preventDefault: () => void };

export const openObjectOnClick =
  (open: (url: string) => boolean) => (event: LinkClick) => {
    const link = closestAt<HTMLAnchorElement>(event.target, "a[href]");
    const plain = isPlainClick(event);
    if (link !== null && plain && open(link.href)) {
      event.preventDefault();
      return true;
    }
    return false;
  };
