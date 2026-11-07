import type { ConversationId } from "@avazal/schema/chat/ids";
import { Button } from "@avazal/ui/components/buttons/button";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { createPortal } from "react-dom";
import { validateChatSearch } from "@/chat/search/chat-search";
import type { ChatSearchInput } from "@/chat/view/chat-view";
import { useTabActionsSlot } from "@/components/chat/tabs/tab-actions-slot";
import { useStore } from "@/lib/storage/external-store";
import { todoReturn } from "@/tasks/todo-places";

export function BackToTodo({
  conversationId,
}: {
  readonly conversationId: ConversationId;
}) {
  const back = useStore(todoReturn);
  const navigate = useNavigate();
  const slot = useTabActionsSlot();
  if (slot === null || back === null || back.target !== conversationId) {
    return null;
  }
  const search = (prev: ChatSearchInput) =>
    validateChatSearch({
      workspace: prev.workspace,
      conversation: back.conversationId,
      panel: `list:${back.fileId}`,
    });
  return createPortal(
    <Button
      className="max-w-60 gap-1.5 px-2.5"
      data-design="back-to-todo"
      onClick={() => {
        todoReturn.set(null);
        navigate({ to: ".", search }).catch(() => undefined);
      }}
      size="compact-md"
      variant="soft"
    >
      <ArrowLeftIcon className="size-3.5 shrink-0 text-icon" />
      <span className="truncate">{`Back to ${back.label}`}</span>
    </Button>,
    slot
  );
}
