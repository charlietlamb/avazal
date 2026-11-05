import type { ConversationId } from "@avazal/schema/chat-ids";
import { Button } from "@avazal/ui/components/button";
import { useNavigate } from "@tanstack/react-router";
import { validateChatSearch } from "@/chat/chat-search";
import type { ChatSearchInput } from "@/chat/chat-view";
import { useStore } from "@/lib/external-store";
import { todoReturn } from "@/tasks/todo-places";

export function BackToTodo({
  conversationId,
}: {
  readonly conversationId: ConversationId;
}) {
  const back = useStore(todoReturn);
  const navigate = useNavigate();
  if (back === null || back.target !== conversationId) {
    return null;
  }
  const search = (prev: ChatSearchInput) =>
    validateChatSearch({
      workspace: prev.workspace,
      conversation: back.conversationId,
      panel: `list:${back.fileId}`,
    });
  return (
    <div className="flex shrink-0 px-6 pt-2" data-design="back-to-todo">
      <Button
        onClick={() => {
          todoReturn.set(null);
          navigate({ to: ".", search }).catch(() => undefined);
        }}
        size="mail"
        variant="line"
      >
        {`Back to ${back.label}`}
      </Button>
    </div>
  );
}
