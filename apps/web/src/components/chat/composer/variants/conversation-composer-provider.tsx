import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import type { ReactNode } from "react";
import { ComposerAgentContext } from "@/components/chat/composer/agent/composer-agent-context";
import { BroadcastConfirmDialog } from "@/components/chat/composer/broadcast-confirm-dialog";
import { ComposerProvider } from "@/components/chat/composer/frame/composer-provider";
import { ConversationComposerContext } from "@/components/chat/composer/variants/conversation-composer-context";
import { useConversationComposerSetup } from "@/components/chat/composer/variants/use-conversation-composer-setup";

export function ConversationComposerProvider({
  children,
  ...options
}: {
  readonly autoFocus?: boolean;
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly onEditLast?: () => void;
  readonly placeholder: string;
  readonly threadRootId: ExternalId | null;
}) {
  const { agent, composer, held, release, sendHeld, value } =
    useConversationComposerSetup(options);
  return (
    <ComposerProvider
      actions={composer.actions}
      meta={composer.meta}
      state={composer.state}
    >
      <ConversationComposerContext value={value}>
        <ComposerAgentContext value={agent}>
          {children}
          <DialogPresence value={held}>
            {(submission) => (
              <BroadcastConfirmDialog
                conversation={options.conversation}
                onCancel={release}
                onConfirm={() => sendHeld(submission)}
                submission={submission}
                thread={options.threadRootId !== null}
              />
            )}
          </DialogPresence>
        </ComposerAgentContext>
      </ConversationComposerContext>
    </ComposerProvider>
  );
}
