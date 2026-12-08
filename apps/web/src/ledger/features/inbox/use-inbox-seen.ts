import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import type { InboxView } from "@/ledger/queries/compose-inbox";
import {
  INBOX_GROUPS,
  inboxListOptions,
  seenMutation,
} from "@/ledger/queries/inbox-queries";

const SEEN_AFTER_MS = 1000;

export function useInboxSeen({ item }: InboxView) {
  const client = useQueryClient();
  const seen = useMutation({
    ...seenMutation(),
    onSuccess: (_data, ask) => {
      for (const group of INBOX_GROUPS) {
        client.setQueryData(inboxListOptions(group).queryKey, (views) =>
          views?.map((view) =>
            view.item.ask === ask
              ? { ...view, item: { ...view.item, unread: false } }
              : view
          )
        );
      }
    },
  });
  const markSeen = useEffectEvent(() => seen.mutate(item.ask));
  const shouldMarkSeen = item.reason !== "approval" && item.unread;
  useEffect(() => {
    if (!shouldMarkSeen) {
      return;
    }
    const timer = setTimeout(markSeen, SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [shouldMarkSeen]);
}
