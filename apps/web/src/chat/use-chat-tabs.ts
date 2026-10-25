import type { ConversationId } from "@avazal/schema/chat-ids";
import { useLayoutEffect } from "react";
import { parseTabs, withoutTab, withTab } from "@/chat/chat-tabs";
import {
  readStoredValue,
  storeValue,
  useStoredValue,
} from "@/lib/use-stored-value";

export function useChatTabs(
  storageKey: string,
  current: ConversationId | null,
  fallback: readonly ConversationId[]
) {
  const { value } = useStoredValue(storageKey, null);
  const saved = parseTabs(value, fallback);
  const tabs = current === null ? saved : withTab(saved, current);
  useLayoutEffect(() => {
    if (current !== null) {
      const stored = parseTabs(readStoredValue(storageKey), fallback);
      storeValue(storageKey, JSON.stringify(withTab(stored, current)));
    }
  }, [current, fallback, storageKey]);
  return {
    tabs,
    close: (id: ConversationId) =>
      storeValue(storageKey, JSON.stringify(withoutTab(tabs, id))),
  };
}
