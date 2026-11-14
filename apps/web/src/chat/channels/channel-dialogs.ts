import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ConversationId } from "@avazal/schema/chat/ids";
import type { SidebarSection } from "@avazal/schema/chat/sidebar/sections";
import type { InviteAudience } from "@/chat/channels/invite-audience";
import { createStore, useStore } from "@/lib/storage/external-store";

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
  | {
      readonly kind: "invite";
      readonly conversation: Conversation;
      readonly audience?: InviteAudience;
    }
  | {
      readonly kind: "kick";
      readonly conversation: Conversation;
      readonly member: Member;
    }
  | { readonly kind: "leave"; readonly conversation: Conversation }
  | { readonly kind: "archive"; readonly conversation: Conversation }
  | { readonly kind: "make-private"; readonly conversation: Conversation }
  | { readonly kind: "unarchive"; readonly conversation: Conversation };

const current = createStore<ChannelDialog | null>(null);
let returnFocusTo: HTMLElement | null = null;

export const openChannelDialog = (
  dialog: ChannelDialog,
  returnFocus: HTMLElement | null = null
) => {
  if (current.get() === null) {
    returnFocusTo =
      returnFocus ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
  }
  current.set(dialog);
};

export const closeChannelDialog = () => current.set(null);

export const restoreChannelDialogFocus = () =>
  current.get() === null ? (returnFocusTo ?? true) : false;

export const useChannelDialog = () => useStore(current);
