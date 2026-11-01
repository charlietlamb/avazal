import type { SummaryOf } from "@avazal/schema/refs/object-summary";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { validateChatSearch } from "@/chat/chat-view";
import { withPane } from "@/objects/object-pane-search";
import { refOf, refQuery } from "@/objects/ref-queries";

export const conversationSearchOf = (summary: SummaryOf<"Conversation">) =>
  validateChatSearch({
    workspace: summary.workspaceId,
    conversation: summary.id,
    message: summary.message,
    thread: summary.thread,
  });

const openOutside = (url: string) => {
  globalThis.open(url, "_blank", "noopener,noreferrer");
};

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

interface LinkClick {
  readonly altKey: boolean;
  readonly button: number;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly preventDefault: () => void;
  readonly shiftKey: boolean;
  readonly target: EventTarget | null;
}

export const openObjectOnClick =
  (open: (url: string) => boolean) => (event: LinkClick) => {
    const target = event.target as Partial<Element> | null;
    const link =
      typeof target?.closest === "function"
        ? target.closest<HTMLAnchorElement>("a[href]")
        : null;
    const plain =
      event.button === 0 &&
      !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
    if (link !== null && plain && open(link.href)) {
      event.preventDefault();
      return true;
    }
    return false;
  };
