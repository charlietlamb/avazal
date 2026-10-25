import type { SidebarRow } from "@avazal/schema/chat-api";
import { type ChatMenuInput, chatMenuGroups } from "@/chat/chat-menu-items";
import { useCommandMenuQuery } from "@/command-menu/command-menu-state";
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
  const query = useCommandMenuQuery();
  useCommandSource({
    scope: "space",
    placeholder: "Type a command or jump to a conversation",
    build: () => chatMenuGroups({ me, members, query, rows, run, show }),
  });
  return null;
}
