import type { ThreadPage } from "@avazal/schema/chat-api";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { useEffect, useEffectEvent, useState } from "react";
import type { SlackImporter } from "@/chat/slack-importer";

export function useThreadImport(
  importer: SlackImporter | null,
  conversationId: ExternalId | null,
  page: ThreadPage | undefined,
  refetch: () => unknown
) {
  const [settled, setSettled] = useState<string | null>(null);
  const rootId = page?.missingReplies ? page.root.id : null;
  const key =
    importer === null || conversationId === null || rootId === null
      ? null
      : `${conversationId}:${rootId}`;
  const run = useEffectEvent((current: string) => {
    if (importer === null || conversationId === null || rootId === null) {
      return () => undefined;
    }
    let live = true;
    importer.thread(conversationId, rootId).then(() => {
      if (live) {
        setSettled(current);
        refetch();
      }
    });
    return () => {
      live = false;
    };
  });
  useEffect(() => (key === null ? undefined : run(key)), [key]);
  return key !== null && settled !== key;
}
