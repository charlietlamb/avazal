import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { emojiQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { emojiSet } from "@/chat/emoji/emoji";
import {
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";

export function SlackEmojiScope({
  children,
}: {
  readonly children: ReactNode;
}) {
  const directory = useChatDirectory();
  const workspaces = useQuery(workspacesQuery);
  const slack =
    workspaces.data?.find(
      (connection) => connection.workspace.provider === "slack"
    )?.workspace ?? null;
  const emoji = useQuery(emojiQuery(slack?.id ?? null));
  return (
    <ChatDirectoryContext
      value={{
        ...directory,
        capabilities: slack?.capabilities ?? directory.capabilities,
        emoji: emojiSet(emoji.data ?? []),
        workspaceId: slack?.id ?? directory.workspaceId,
        workspaceName: slack?.name ?? directory.workspaceName,
      }}
    >
      {children}
    </ChatDirectoryContext>
  );
}
