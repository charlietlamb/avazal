import type { SidebarRow } from "@avazal/schema/chat-api";
import { type ChatMenuInput, chatMenuGroups } from "@/chat/chat-menu-items";
import { useCommandSource } from "@/command-menu/command-sources";
import { useChatDirectory } from "@/components/chat/chat-context";

export function ChatCommandSource({
  rows,
  run,
  show,
}: Pick<ChatMenuInput, "run" | "show"> & {
  readonly rows: readonly SidebarRow[];
}) {
  const { me, members } = useChatDirectory();
  useCommandSource({
    app: "chat",
    scope: "space",
    build: () => chatMenuGroups({ me, members, rows, run, show }),
    search: (query) => show({ kind: "search", query, type: "messages" }),
  });
  return null;
}
