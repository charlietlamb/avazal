import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { MissingProvider } from "@avazal/ui/lib/missing-provider";
import { createContext, use } from "react";
import type { Speaker } from "@/chat/directory/chat-directory";
import type { MessageActions } from "@/chat/messages/message-mutations";
import type {
  BarState,
  MessageOverlay,
  MessageTarget,
} from "@/chat/messages/message-ui-store";
import type { ThreadMark } from "@/panes/pane-store";

interface MessageState {
  readonly bar: BarState;
  readonly editing: boolean;
  readonly message: ChatMessage;
  readonly overlay: MessageOverlay | null;
  readonly target: MessageTarget;
  readonly thread: ThreadMark;
}

export interface MessageCommands {
  readonly api: MessageActions;
  readonly closeOverlay: () => void;
  readonly hover: (on: boolean) => void;
  readonly setOverlay: (overlay: MessageOverlay, open: boolean) => void;
  readonly startEditing: () => void;
  readonly stopEditing: () => void;
}

interface MessageMeta {
  readonly conversation: Conversation | undefined;
  readonly own: boolean;
  readonly speaker: Speaker;
}

export interface MessageContextValue {
  readonly actions: MessageCommands | null;
  readonly meta: MessageMeta;
  readonly state: MessageState;
}

export const MessageContext = createContext<MessageContextValue | null>(null);

export function useMessage(): MessageContextValue {
  const value = use(MessageContext);
  if (value === null) {
    throw new MissingProvider({
      provider: "MessageContext",
      message: "Message parts render inside a Message provider",
    });
  }
  return value;
}

export const useMessageTarget = (): MessageTarget | null =>
  use(MessageContext)?.state.target ?? null;

export const useMessageThread = (): ThreadMark =>
  use(MessageContext)?.state.thread ?? "closed";
