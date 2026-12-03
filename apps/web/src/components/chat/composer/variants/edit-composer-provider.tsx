import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { useComposerEngine } from "@/chat/composer/editor/use-composer-engine";
import type { ComposerSeed } from "@/chat/composer/sending/chat-write";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";

const FOCUSED: ComposerSeed = {
  content: null,
  picking: false,
  state: { focused: true },
  target: "stream",
};

export function EditComposerProvider({
  children,
  conversation,
  initial,
  label,
  messageId,
  onBlur,
  onCancel,
  onChange,
  onFiles,
  onSave,
  placeholder = "",
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly initial: RichText;
  readonly label: string;
  readonly messageId?: ExternalId;
  readonly onBlur?: () => void;
  readonly onCancel: () => void;
  readonly onChange?: (content: RichText) => void;
  readonly onFiles?: (files: readonly File[]) => void;
  readonly onSave: (content: RichText) => void;
  readonly placeholder?: string;
}) {
  const dialog = useRef(false);
  const composer = useComposerEngine({
    attach: false,
    conversation,
    initial,
    label,
    mode:
      messageId === undefined
        ? { kind: "note" }
        : { kind: "edit", messageId, initial },
    onBlur: () => {
      if (!dialog.current) {
        onBlur?.();
      }
    },
    onCancel,
    onChange,
    onFiles,
    onSubmit: (submission) => {
      onSave(submission.content);
      return "sent";
    },
    placeholder,
    seed: FOCUSED,
  });
  const dialogOpen = composer.state.dialog !== "none";
  useLayoutEffect(() => {
    dialog.current = dialogOpen;
  }, [dialogOpen]);
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      {children}
    </ComposerProvider>
  );
}
