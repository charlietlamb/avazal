import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useStore } from "@tanstack/react-form";
import type { ReactNode } from "react";
import { useComposerEngine } from "@/chat/composer/use-composer-engine";
import { ComposerProvider } from "@/components/chat/composer/composer-provider";
import { ForwardContext } from "@/components/chat/composer/forward-context";

export type ForwardMessage = (
  message: ChatMessage,
  target: ConversationId,
  note: RichText | null
) => Promise<unknown>;

const IGNORE = () => undefined;

export function ForwardComposerProvider({
  children,
  conversation,
  message,
  onClose,
  onForward,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly message: ChatMessage;
  readonly onClose: () => void;
  readonly onForward: ForwardMessage;
}) {
  const composer = useComposerEngine({
    attach: false,
    conversation,
    label: "Add a message",
    mode: { kind: "note" },
    onSubmit: () => submit(),
    placeholder: "Add a message, if you'd like",
    seed: null,
  });
  const form = useAppForm({
    defaultValues: { target: null as ConversationId | null },
    onSubmit: async ({ value }) => {
      if (value.target === null) {
        return;
      }
      const note = composer.read();
      await onForward(
        message,
        value.target,
        note.blocks.length === 0 ? null : note
      );
      onClose();
    },
  });
  const target = useStore(form.store, (state) => state.values.target);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  function submit() {
    form.handleSubmit().catch(IGNORE);
  }
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      <ForwardContext
        value={{
          state: { submitting, target },
          actions: {
            close: onClose,
            pick: (next) => form.setFieldValue("target", next),
            submit,
          },
          meta: { message },
        }}
      >
        {children}
      </ForwardContext>
    </ComposerProvider>
  );
}
