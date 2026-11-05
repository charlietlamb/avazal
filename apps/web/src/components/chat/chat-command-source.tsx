import type { ChatCommandId } from "@/chat/chat-commands";
import type { ChatView } from "@/chat/chat-view";
import { useCommandSource } from "@/command-menu/command-sources";
import { chatMenuGroups } from "@/components/chat/chat-menu-items";

export function ChatCommandSource({
  run,
  show,
}: {
  readonly run: (id: ChatCommandId) => void;
  readonly show: (view: ChatView) => void;
}) {
  useCommandSource({
    app: "chat",
    scope: "space",
    build: () => chatMenuGroups(run),
    search: (query) => show({ kind: "search", query, type: "messages" }),
  });
  return null;
}
