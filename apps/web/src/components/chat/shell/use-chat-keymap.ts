import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useKeymap } from "@avazal/ui/hooks/keyboard/use-keymap";
import { useNavigate } from "@tanstack/react-router";
import {
  CHAT_KEY_COMMANDS,
  type ChatKeyCommand,
  commandTarget,
} from "@/chat/commands/chat-keymap";
import { focusThreadComposer } from "@/chat/composer/editor/thread-focus";
import { useLater } from "@/chat/later/use-later";
import { newestReadable } from "@/chat/messages/history/newest-readable";
import { messageKeyOf } from "@/chat/messages/message-key";
import type {
  MessageTarget,
  MessageUiStore,
} from "@/chat/messages/message-ui-store";
import { patchChatSearch } from "@/chat/search/chat-search-patches";
import {
  setOverlay,
  useMessageActions,
} from "@/components/chat/message/message-actions-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { chatKeyBlocked } from "@/components/chat/shell/chat-key-blocked";
import { useCommandKeys } from "@/keyboard/use-command-keys";
import { usePaneId } from "@/panes/pane-context";
import { closePane } from "@/panes/pane-store";
import { useOpenThread } from "@/panes/use-open-thread";

export function useChatKeymap({
  conversation,
  messages,
  threadOpen,
  threadRoot,
}: {
  readonly conversation: Conversation;
  readonly messages: readonly ChatMessage[];
  readonly threadOpen: boolean;
  readonly threadRoot: ChatMessage | null;
}) {
  const value = useMessageActions();
  const navigate = useNavigate();
  const later = useLater(useChatDirectory().workspaceId);
  const openThread = useOpenThread();
  const paneId = usePaneId();

  const go = (
    conversationId: Conversation["id"],
    threadId: ChatMessage["id"] | null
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
      ChatKeyCommand,
      (target: MessageTarget, store: MessageUiStore) => boolean
    >
  > = {
    agent: (target, store) => {
      setOverlay(store, target, "agent", true);
      return true;
    },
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
      const threadId = message.thread?.rootId ?? message.id;
      const view = {
        kind: "conversation",
        conversationId: message.conversationId,
        threadId,
      } as const;
      focusThreadComposer(threadId);
      if (!openThread(view)) {
        go(message.conversationId, threadId);
      }
      return true;
    },
  };

  const dismiss = (store: MessageUiStore): boolean => {
    const ui = store.get();
    if (ui.active !== null || ui.editing !== null) {
      store.set({ active: null, editing: null });
      return true;
    }
    if (threadOpen && paneId !== null) {
      closePane(paneId);
    } else if (threadOpen) {
      go(conversation.id, null);
    }
    return threadOpen;
  };

  const run = (command: ChatKeyCommand, store: MessageUiStore): boolean => {
    const newest = newestReadable(messages);
    const target = commandTarget(command, store.get(), {
      newest: newest === null ? null : { message: newest, place: "stream" },
      threadRoot:
        threadRoot === null ? null : { message: threadRoot, place: "thread" },
    });
    return target !== null && ACT[command](target, store);
  };

  useCommandKeys(
    Object.fromEntries(
      Object.entries(CHAT_KEY_COMMANDS).map(([id, command]) => [
        id,
        () => value !== null && run(command, value.store),
      ])
    ),
    { ignore: chatKeyBlocked }
  );
  useKeymap(
    { escape: () => value !== null && dismiss(value.store) },
    { ignore: chatKeyBlocked }
  );
}
