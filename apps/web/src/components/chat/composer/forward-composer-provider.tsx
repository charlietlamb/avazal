import type { Conversation } from "@avazal/schema/chat";
import type { ConversationId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { MAYBE_DELIVERED } from "@/chat/composer/outbox";
import { failureReason, sendFailureStatus } from "@/chat/composer/send-failure";
import { useComposerEngine } from "@/chat/composer/use-composer-engine";
import { useChatDirectory } from "@/components/chat/chat-context";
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
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? "Slack";
  const [unconfirmed, setUnconfirmed] = useState<ReadonlySet<ConversationId>>(
    () => new Set()
  );
  const composer = useComposerEngine({
    attach: false,
    conversation,
    label: "Add a message",
    mode: { kind: "note" },
    onSubmit: () => {
      submit();
      return "sent";
    },
    placeholder: "Add a message, if you'd like",
    seed: null,
  });
  const save = useMutation({
    mutationFn: ({
      target,
      note,
    }: {
      target: ConversationId;
      note: RichText | null;
    }) => onForward(message, target, note),
    onSuccess: onClose,
    onError: (error, { target }) => {
      if (MAYBE_DELIVERED.has(sendFailureStatus(error, service)._tag)) {
        setUnconfirmed((current) => new Set(current).add(target));
      }
    },
  });
  const form = useAppForm({
    defaultValues: { target: null as ConversationId | null },
    onSubmit: async ({ value }) => {
      if (
        value.target === null ||
        save.isPending ||
        unconfirmed.has(value.target)
      ) {
        return;
      }
      const note = composer.read();
      await save.mutateAsync({
        target: value.target,
        note: note.blocks.length === 0 ? null : note,
      });
    },
  });
  const target = useStore(form.store, (state) => state.values.target);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const targetUnconfirmed = target !== null && unconfirmed.has(target);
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
          state: {
            submitting,
            target,
            error:
              save.isError && !targetUnconfirmed
                ? failureReason(save.error, service)
                : null,
            unconfirmed: targetUnconfirmed,
          },
          actions: {
            close: () => {
              if (!submitting) {
                onClose();
              }
            },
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
