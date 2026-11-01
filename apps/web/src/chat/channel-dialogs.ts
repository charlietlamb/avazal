import type { Conversation, Member } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { SidebarSection } from "@avazal/schema/chat-sidebar-sections";
import { useSyncExternalStore } from "react";

export type EditField = "name" | "topic" | "purpose";

export type SectionDialog =
  | {
      readonly kind: "section-new";
      readonly conversationId: ConversationId | null;
    }
  | { readonly kind: "section-rename"; readonly section: SidebarSection }
  | { readonly kind: "section-delete"; readonly section: SidebarSection };

export const isSectionDialog = (
  dialog: ChannelDialog
): dialog is SectionDialog => dialog.kind.startsWith("section-");

export type ChannelDialog =
  | SectionDialog
  | { readonly kind: "create" }
  | { readonly kind: "browse" }
  | {
      readonly kind: "edit";
      readonly conversation: Conversation;
      readonly field: EditField;
    }
  | { readonly kind: "workflows"; readonly conversation: Conversation }
  | { readonly kind: "invite"; readonly conversation: Conversation }
  | {
      readonly kind: "kick";
      readonly conversation: Conversation;
      readonly member: Member;
    }
  | { readonly kind: "leave"; readonly conversation: Conversation }
  | { readonly kind: "archive"; readonly conversation: Conversation }
  | { readonly kind: "unarchive"; readonly conversation: Conversation };

let current: ChannelDialog | null = null;
let returnFocusTo: HTMLElement | null = null;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const set = (next: ChannelDialog | null) => {
  current = next;
  for (const listener of listeners) {
    listener();
  }
};

export const openChannelDialog = (
  dialog: ChannelDialog,
  returnFocus: HTMLElement | null = null
) => {
  if (current === null) {
    returnFocusTo =
      returnFocus ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
  }
  set(dialog);
};

export const closeChannelDialog = () => set(null);

export const restoreChannelDialogFocus = () =>
  current === null ? (returnFocusTo ?? true) : false;

export const useChannelDialog = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
