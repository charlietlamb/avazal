import type { ChatCommandId } from "@/chat/commands/chat-commands";
import { type ChatView, searchView } from "@/chat/view/chat-view";
import { useCommandSource } from "@/command-menu/sources/command-sources";
import { chatMenuGroups } from "@/components/chat/shell/chat-menu-items";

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
    search: (query) => show(searchView(query)),
  });
  return null;
}
