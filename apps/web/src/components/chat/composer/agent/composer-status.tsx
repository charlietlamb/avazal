import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ComposerAgentHint } from "@/components/chat/composer/agent/composer-agent-hint";
import { TypingIndicator } from "@/components/chat/stream/typing-indicator";

export function ComposerStatus({
  conversationId,
  threadRootId,
}: {
  readonly conversationId: ConversationId;
  readonly threadRootId: ExternalId | null;
}) {
  return (
    <div className="flex h-6 items-center">
      <TypingIndicator
        className="min-w-0 flex-1"
        conversationId={conversationId}
        threadRootId={threadRootId}
      />
      <ComposerAgentHint />
    </div>
  );
}
