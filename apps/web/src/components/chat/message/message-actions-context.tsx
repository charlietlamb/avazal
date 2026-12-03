import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  createContext,
  type ReactNode,
  use,
  useState,
  useSyncExternalStore,
} from "react";
import type { MessageActions } from "@/chat/messages/message-mutations";
import {
  barState,
  createMessageUiStore,
  type MessageOverlay,
  type MessageTarget,
  type MessageUi,
  type MessageUiStore,
  readScope,
  targetKey,
} from "@/chat/messages/message-ui-store";

import { forgetThreadReads } from "@/chat/messages/thread-auto-reads";

interface MessageActionsValue {
  readonly actions: MessageActions;
  readonly store: MessageUiStore;
}

const MessageActionsContext = createContext<MessageActionsValue | null>(null);

export function MessageActionsProvider({
  actions,
  children,
  initial,
}: {
  readonly actions: MessageActions;
  readonly children: ReactNode;
  readonly initial: MessageUi;
}) {
  const [store] = useState(() => createMessageUiStore(initial));
  const markUnread = (message: ChatMessage) => {
    const root = message.thread?.rootId ?? null;
    const threadRootId = root === message.id ? null : root;
    const scope = readScope(message.conversationId, threadRootId);
    if (threadRootId !== null) {
      forgetThreadReads(scope);
    }
    store.set({ held: scope, active: null });
    actions.markUnread(message);
  };
  return (
    <MessageActionsContext
      value={{ actions: { ...actions, markUnread }, store }}
    >
      {children}
    </MessageActionsContext>
  );
}

export function useMessageActions(): MessageActionsValue | null {
  return use(MessageActionsContext);
}

export function useMessageUi<T>(
  store: MessageUiStore | undefined,
  select: (ui: MessageUi) => T,
  fallback: T
): T {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => (store === undefined ? fallback : select(store.get())),
    () => fallback
  );
}

const noSubscribe = () => () => undefined;

export function useMessageBar(target: MessageTarget | null) {
  const value = useMessageActions();
  const key = target === null ? "" : targetKey(target);
  const bar = useMessageUi(value?.store, (ui) => barState(ui, key), "hidden");
  const editing = useMessageUi(
    value?.store,
    (ui) => ui.editing !== null && targetKey(ui.editing) === key,
    false
  );
  return { bar, editing, key };
}

export const setOverlay = (
  store: MessageUiStore,
  target: MessageTarget,
  overlay: MessageOverlay,
  open: boolean
) => {
  if (open) {
    store.set({ active: { ...target, overlay } });
    return;
  }
  const { active } = store.get();
  if (
    active !== null &&
    active.overlay === overlay &&
    targetKey(active) === targetKey(target)
  ) {
    store.set({ active: null });
  }
};

export function useOverlay(
  store: MessageUiStore | undefined,
  key: string
): MessageOverlay | null {
  return useMessageUi(
    store,
    (ui) =>
      ui.active !== null && targetKey(ui.active) === key
        ? ui.active.overlay
        : null,
    null
  );
}
