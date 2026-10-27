import type { Conversation } from "@avazal/schema/chat";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { type ChatKeyCommand, chatCommand } from "@/chat/chat-keymap";
import { patchChatSearch } from "@/chat/chat-view";
import type { MessageTarget, MessageUiStore } from "@/chat/message-ui-store";
import {
  setOverlay,
  useMessageActions,
} from "@/components/chat/message-actions-context";
import { newestReadable } from "@/components/chat/use-auto-read";

const BLOCKING =
  'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="alertdialog"], [role="listbox"]';

const blocked = (target: EventTarget | null) =>
  target instanceof Element && target.closest(BLOCKING) !== null;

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
    const newest = newestReadable(messages);
    const target: MessageTarget | null =
      ui.hovered ??
      (newest === null ? null : { message: newest, place: "stream" });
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

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const command = chatCommand(event);
    if (
      command !== null &&
      value !== null &&
      !event.defaultPrevented &&
      !blocked(event.target) &&
      run(command, value.store)
    ) {
      event.preventDefault();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export function useEscapeToMarkRead(onMarkRead: (() => void) | null) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      onMarkRead !== null &&
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !blocked(event.target)
    ) {
      event.preventDefault();
      onMarkRead();
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
