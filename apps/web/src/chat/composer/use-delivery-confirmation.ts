import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useChatWrite, useOutboxEntries } from "@/chat/composer/chat-write";
import {
  deliveryQuery,
  needsConfirmation,
} from "@/chat/composer/delivery-query";
import { landedCopy, settle } from "@/chat/composer/outbox";
import { land } from "@/chat/composer/use-outbox-delivery";
import { useChatDirectory } from "@/components/chat/chat-context";

export function useDeliveryConfirmation() {
  const entries = useOutboxEntries().filter(needsConfirmation);
  const { outbox } = useChatWrite();
  const { me } = useChatDirectory();
  const client = useQueryClient();
  const groups = [
    ...new Map(
      entries.map((entry) => [
        JSON.stringify(deliveryQuery(entry).queryKey),
        entry,
      ])
    ).values(),
  ];
  const results = useQueries({
    queries: groups.map((entry) => ({
      ...deliveryQuery(entry),
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
    })),
  });
  useEffect(() => {
    for (const entry of entries) {
      const messages = client.getQueryData(deliveryQuery(entry).queryKey) ?? [];
      const copy = landedCopy(entry, messages, me);
      if (copy) {
        settle(entry.id, copy.id);
        land(client, entry, copy);
        outbox.remove(entry.id);
      }
    }
  }, [client, entries, me, outbox, results]);
}
