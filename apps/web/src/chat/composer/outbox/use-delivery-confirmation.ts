import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import {
  deliveryQuery,
  needsConfirmation,
} from "@/chat/composer/outbox/delivery-query";
import { landedCopy, type OutboxEntry } from "@/chat/composer/outbox/outbox";
import { landEntry } from "@/chat/composer/outbox/outbox-landing";
import {
  useChatWrite,
  useOutboxEntries,
} from "@/chat/composer/sending/chat-write";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const groupKey = (entry: OutboxEntry) =>
  JSON.stringify(deliveryQuery(entry).queryKey);

export function useDeliveryConfirmation() {
  const entries = useOutboxEntries().filter(needsConfirmation);
  const { outbox } = useChatWrite();
  const { me } = useChatDirectory();
  const client = useQueryClient();
  const groups = [
    ...new Map(entries.map((entry) => [groupKey(entry), entry])).values(),
  ];
  const landed = useQueries({
    queries: groups.map((entry) => ({
      ...deliveryQuery(entry),
      refetchInterval: 5000,
      refetchIntervalInBackground: true,
    })),
    combine: (results) => {
      const messages = new Map(
        groups.map((entry, index) => [
          groupKey(entry),
          results[index]?.data ?? [],
        ])
      );
      return entries.flatMap((entry) => {
        const copy = landedCopy(entry, messages.get(groupKey(entry)) ?? [], me);
        return copy === undefined ? [] : [{ copy, entry }];
      });
    },
  });
  const landedKey = landed
    .map(({ copy, entry }) => `${entry.id}:${copy.id}`)
    .join(",");
  const landAll = useEffectEvent(() => {
    for (const { copy, entry } of landed) {
      landEntry(client, entry, copy);
      outbox.remove(entry.id);
    }
  });
  useEffect(() => {
    if (landedKey !== "") {
      landAll();
    }
  }, [landedKey]);
}
