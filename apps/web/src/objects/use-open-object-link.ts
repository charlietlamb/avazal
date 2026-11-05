import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { validateChatSearch } from "@/chat/chat-search";
import { openOutside } from "@/lib/open-outside";
import {
  closestAt,
  isPlainClick,
  type PlainClickEvent,
} from "@/lib/plain-click";
import { withPane } from "@/objects/object-pane-search";
import { refOf, refQuery } from "@/objects/ref-queries";

export const conversationSearchOf = (summary: SummaryOf<"Conversation">) =>
  validateChatSearch({
    workspace: summary.workspaceId,
    conversation: summary.id,
    message: summary.message,
    thread: summary.thread,
  });

export function useOpenObjectLink() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return useCallback(
    (url: string): boolean => {
      const ref = refOf(url);
      if (ref === null) {
        return false;
      }
      client
        .fetchQuery(refQuery(url, ref))
        .then((summary) => {
          if (summary === null) {
            openOutside(url);
          } else if (summary._tag === "Conversation") {
            navigate({ to: "/chat", search: conversationSearchOf(summary) });
          } else {
            navigate({ to: ".", search: withPane(summary.id) });
          }
        })
        .catch(() => openOutside(url));
      return true;
    },
    [client, navigate]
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
