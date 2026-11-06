import type { ConversationId } from "@avazal/schema/chat-ids";
import { FLOATING_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowLeftIcon } from "@phosphor-icons/react";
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
    <button
      className={cn(
        FLOATING_SURFACE,
        "pointer-events-auto relative flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-2.5 font-medium text-label leading-4 outline-none hover:bg-menu-selected focus-visible:ring-2 focus-visible:ring-ring/40"
      )}
      data-design="back-to-todo"
      onClick={() => {
        todoReturn.set(null);
        navigate({ to: ".", search }).catch(() => undefined);
      }}
      type="button"
    >
      <ArrowLeftIcon className="size-3.5 shrink-0 text-icon" />
      <span className="truncate">{`Back to ${back.label}`}</span>
    </button>
  );
}
