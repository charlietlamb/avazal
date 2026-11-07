import type { Conversation } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ReactNode } from "react";
import { ComposerProvider } from "@/components/chat/composer/composer-provider";
import { ForwardContext } from "@/components/chat/composer/forward-context";
import {
  type ForwardMessage,
  useForwardComposer,
} from "@/components/chat/composer/use-forward-composer";

export function ForwardComposerProvider({
  children,
  ...options
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly message: ChatMessage;
  readonly onClose: () => void;
  readonly onForward: ForwardMessage;
}) {
  const { composer, value } = useForwardComposer(options);
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      <ForwardContext value={value}>{children}</ForwardContext>
    </ComposerProvider>
  );
}
