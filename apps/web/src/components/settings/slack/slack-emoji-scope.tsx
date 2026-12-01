import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { emojiQuery } from "@/chat/data/chat-queries";
import { emojiSet } from "@/chat/emoji/emoji";
import {
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";
import { useSlackWorkspace } from "@/components/settings/slack/use-slack-workspace";

export function SlackEmojiScope({
  children,
}: {
  readonly children: ReactNode;
}) {
  const directory = useChatDirectory();
  const slack = useSlackWorkspace();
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
