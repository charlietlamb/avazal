import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useNavigate } from "@tanstack/react-router";
import {
  type ChatKeyCommand,
  chatCommand,
  commandTarget,
} from "@/chat/chat-keymap";
import { patchChatSearch } from "@/chat/chat-search-patches";
import { messageKeyOf } from "@/chat/message-key";
import type { MessageTarget, MessageUiStore } from "@/chat/message-ui-store";
import { newestReadable } from "@/chat/newest-readable";
import { useLater } from "@/chat/use-later";
import { useChatDirectory } from "@/components/chat/chat-context";
import { chatKeyBlocked } from "@/components/chat/chat-key-blocked";
import {
  setOverlay,
  useMessageActions,
} from "@/components/chat/message-actions-context";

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
  const later = useLater(useChatDirectory().workspaceId);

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

  const ACT: Readonly<
    Record<
      Exclude<ChatKeyCommand, "escape">,
      (target: MessageTarget, store: MessageUiStore) => boolean
    >
  > = {
    forward: (target, store) => {
      setOverlay(store, target, "forward", true);
      return true;
    },
    react: (target, store) => {
      if (conversation.archived) {
        return false;
      }
      setOverlay(store, target, "picker", true);
      return true;
    },
    save: ({ message }) => {
      if (message.deletedAt !== null) {
        return false;
      }
      if (later.isSaved(message)) {
        later.remove(messageKeyOf(message));
      } else {
        later.save(message);
      }
      return true;
    },
    thread: ({ message }) => {
      go(message.thread?.rootId ?? message.id, message.conversationId);
      return true;
    },
  };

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
    return ACT[command](target, store);
  };

  useKeymap(
    (event) => {
      const command = chatCommand(event);
      return command !== null && value !== null && run(command, value.store);
    },
    { ignore: chatKeyBlocked }
  );
}
