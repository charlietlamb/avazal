import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { ReactNode } from "react";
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
  const composer = useComposerEngine({
    attach: false,
    conversation,
    label: "Edit message",
    mode: { kind: "edit", messageId, initial },
    onCancel: onDone,
    onSubmit: (submission) => {
      onSave(submission.content).catch(() => undefined);
      onDone();
      return "sent";
    },
    placeholder: "Message",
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
