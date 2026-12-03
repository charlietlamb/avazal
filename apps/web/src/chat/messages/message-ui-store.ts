import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { createListeners } from "@/lib/storage/external-store";

export type MessagePlace = "stream" | "thread";

export type MessageOverlay =
  | "menu"
  | "context"
  | "picker"
  | "pills-picker"
  | "delete"
  | "forward"
  | "agent"
  | "item";

export interface MessageTarget {
  readonly message: ChatMessage;
  readonly place: MessagePlace;
}

interface ActiveMessage extends MessageTarget {
  readonly overlay: MessageOverlay;
}

export interface MessageUi {
  readonly active: ActiveMessage | null;
  readonly editing: MessageTarget | null;
  readonly held: string | null;
  readonly hovered: MessageTarget | null;
}

export interface MessageUiStore {
  readonly get: () => MessageUi;
  readonly set: (patch: Partial<MessageUi>) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export const EMPTY_MESSAGE_UI: MessageUi = {
  active: null,
  editing: null,
  held: null,
  hovered: null,
};

export const readScope = (
  conversationId: ConversationId,
  threadRootId: ExternalId | null
) =>
  threadRootId === null ? conversationId : `${conversationId}:${threadRootId}`;

export const targetKey = ({ message, place }: MessageTarget) =>
  `${place}:${message.conversationId}:${message.id}`;

export const isTarget = (target: MessageTarget | null, key: string): boolean =>
  target !== null && targetKey(target) === key;

export type BarState = "hidden" | "shown" | "pinned";

export const barState = (ui: MessageUi, key: string): BarState => {
  if (isTarget(ui.editing, key)) {
    return "hidden";
  }
  if (isTarget(ui.active, key)) {
    return "pinned";
  }
  return ui.active === null && isTarget(ui.hovered, key) ? "shown" : "hidden";
};

export const createMessageUiStore = (initial: MessageUi): MessageUiStore => {
  let state = initial;
  const { notify, subscribe } = createListeners();
  return {
    get: () => state,
    set: (patch) => {
      state = { ...state, ...patch };
      notify();
    },
    subscribe,
  };
};
