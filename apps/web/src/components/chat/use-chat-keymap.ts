import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { useKeymap } from "@avazal/ui/hooks/use-keymap";
import { useNavigate } from "@tanstack/react-router";
import {
  type ChatKeyCommand,
  chatCommand,
  commandTarget,
} from "@/chat/chat-keymap";
import { patchChatSearch } from "@/chat/chat-view";
import type { MessageUiStore } from "@/chat/message-ui-store";
import {
  setOverlay,
  useMessageActions,
} from "@/components/chat/message-actions-context";
import { newestReadable } from "@/components/chat/use-auto-read";

const BLOCKING =
  'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]';

const blocked = (event: KeyboardEvent) =>
  event.defaultPrevented ||
  (event.target instanceof Element && event.target.closest(BLOCKING) !== null);

export function useChatKeymap({
  conversation,
  messages,
  threadOpen,
}: {
  readonly conversation: Conversation;
  readonly messages: readonly ChatMessage[];
  readonly threadOpen: boolean;
}) {
  const value = useMessageActions();
  const navigate = useNavigate();

  const go = (
    threadId: ChatMessage["id"] | null,
    conversationId = conversation.id
  ) =>
    navigate({
      to: ".",
      search: patchChatSearch({
        kind: "conversation",
        conversationId,
        threadId,
      }),
    }).catch(() => undefined);

  const run = (command: ChatKeyCommand, store: MessageUiStore): boolean => {
    const ui = store.get();
    if (command === "escape") {
      if (ui.active !== null || ui.editing !== null) {
        store.set({ active: null, editing: null });
        return true;
      }
      if (threadOpen) {
        go(null);
      }
      return threadOpen;
    }
    const newest = newestReadable(messages);
    const target = commandTarget(
      command,
      ui,
      newest === null ? null : { message: newest, place: "stream" }
    );
    if (target === null) {
      return false;
    }
    if (command === "react") {
      setOverlay(store, target, "picker", true);
      return true;
    }
    go(
      target.message.thread?.rootId ?? target.message.id,
      target.message.conversationId
    );
    return true;
  };

  useKeymap(
    (event) => {
      const command = chatCommand(event);
      return command !== null && value !== null && run(command, value.store);
    },
    { ignore: blocked }
  );
}

export function useEscapeToMarkRead(onMarkRead: (() => void) | null) {
  useKeymap(
    (event) => {
      if (onMarkRead === null || event.key !== "Escape") {
        return false;
      }
      onMarkRead();
      return true;
    },
    { ignore: blocked }
  );
}
