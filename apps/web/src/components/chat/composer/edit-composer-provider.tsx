import type { Conversation } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { ComposerSeed } from "@/chat/composer/chat-write";
import { useComposerEngine } from "@/chat/composer/use-composer-engine";
import { ComposerProvider } from "@/components/chat/composer/composer-provider";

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
  messageId,
  onDone,
  onSave,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly initial: RichText;
  readonly messageId: ExternalId;
  readonly onDone: () => void;
  readonly onSave: (content: RichText) => Promise<unknown>;
}) {
  const save = useMutation({ mutationFn: onSave, onSuccess: onDone });
  const composer = useComposerEngine({
    attach: false,
    conversation,
    label: "Edit message",
    mode: { kind: "edit", messageId, initial },
    onCancel: onDone,
    onSubmit: (submission) => {
      save.mutate(submission.content);
      return "sent";
    },
    placeholder: "Message",
    saving: save.isPending,
    seed: FOCUSED,
  });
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
