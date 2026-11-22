import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { useSearch } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { conversationWithId, speakerOf } from "@/chat/directory/chat-directory";
import {
  isTarget,
  type MessagePlace,
  type MessageTarget,
} from "@/chat/messages/message-ui-store";
import { isOwnMessage } from "@/chat/messages/own-message";
import {
  setOverlay,
  useMessageActions,
  useMessageBar,
  useOverlay,
} from "@/components/chat/message/message-actions-context";
import {
  type MessageCommands,
  MessageContext,
} from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { type ThreadMark, useThreadPaneMark } from "@/panes/pane-store";

export function MessageProvider({
  children,
  message,
  place,
}: {
  readonly children: ReactNode;
  readonly message: ChatMessage;
  readonly place: MessagePlace;
}) {
  const { conversations, me, members } = useChatDirectory();
  const value = useMessageActions();
  const target: MessageTarget = { message, place };
  const { bar, editing, key } = useMessageBar(target);
  const overlay = useOverlay(value?.store, key);
  const rootId =
    place === "stream" && message.thread?.broadcast !== true
      ? message.id
      : null;
  const threadInSearch = useSearch({
    strict: false,
    select: (search) => rootId !== null && search.thread === rootId,
  });
  const paneThread = useThreadPaneMark(rootId);
  const thread: ThreadMark = threadInSearch ? "open" : paneThread;
  const actions: MessageCommands | null =
    value === null
      ? null
      : {
          api: value.actions,
          closeOverlay: () => {
            if (isTarget(value.store.get().active, key)) {
              value.store.set({ active: null });
            }
          },
          hover: (on) => {
            if (on !== isTarget(value.store.get().hovered, key)) {
              value.store.set({ hovered: on ? target : null });
            }
          },
          setOverlay: (next, open) =>
            setOverlay(value.store, target, next, open),
          startEditing: () =>
            value.store.set({ active: null, editing: target }),
          stopEditing: () => value.store.set({ editing: null }),
        };
  return (
    <MessageContext
      value={{
        actions,
        meta: {
          conversation: conversationWithId(
            conversations,
            message.conversationId
          ),
          own: isOwnMessage(message, me),
          speaker: speakerOf(message.author, members),
        },
        state: { bar, editing, message, overlay, target, thread },
      }}
    >
      {children}
    </MessageContext>
  );
}
