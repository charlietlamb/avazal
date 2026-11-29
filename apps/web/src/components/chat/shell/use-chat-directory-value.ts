import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ChatOrg, Conversation, Member } from "@avazal/schema/chat/chat";
import { DEFAULT_HISTORY_DAYS } from "@avazal/schema/chat/chat";
import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { useMemo } from "react";
import type { ChatData } from "@/chat/data/chat-data";
import { type Members, membersById } from "@/chat/directory/chat-directory";
import { type EmojiSet, emojiSet } from "@/chat/emoji/emoji";
import { workspaceState } from "@/chat/workspace/workspace-state";
import type { ChatDirectory } from "@/components/chat/shell/chat-context";
import { equalDeep } from "@/lib/equal-deep";
import { useGrowingMap, useStableMap } from "@/lib/use-stable-map";

const NO_MEMBERS: readonly Member[] = [];

const sameApartFromActivity = (held: Conversation, next: Conversation) =>
  equalDeep(
    { ...held, latestMessageAt: null },
    { ...next, latestMessageAt: null }
  );

const directoryOf = ({
  connectable,
  connection,
  conversations,
  emoji,
  members,
  now,
  orgs,
  withFiles,
}: {
  readonly connectable: readonly ChatProviderId[] | null;
  readonly connection: WorkspaceConnection | null;
  readonly conversations: ReadonlyMap<string, Conversation>;
  readonly emoji: EmojiSet;
  readonly members: Members;
  readonly now: Date;
  readonly orgs: readonly ChatOrg[] | undefined;
  readonly withFiles: boolean;
}): ChatDirectory => ({
  capabilities: connection?.workspace.capabilities ?? null,
  ...(connection?.account.operations
    ? { operations: connection.account.operations }
    : {}),
  connectable: connectable ?? [],
  conversations,
  emoji,
  me: connection?.account.memberId ?? null,
  members,
  now,
  orgs: orgs ?? [],
  ownAppId: connection?.workspace.ownAppId ?? null,
  plan: connection?.workspace.plan ?? null,
  historyDays: connection?.workspace.historyDays ?? DEFAULT_HISTORY_DAYS,
  provider: connection?.workspace.provider ?? null,
  sendingPaused:
    connection !== null && workspaceState(connection) === "disconnected",
  withFiles,
  workspaceId: connection?.workspace.id ?? null,
  workspaceName: connection?.workspace.name ?? null,
});

export function useChatDirectoryValue(
  data: ChatData,
  now: Date,
  withFiles: boolean
): ChatDirectory {
  const connection = data.connection.data;
  const rows = data.sidebar.data?.rows ?? [];
  const conversations = useStableMap(
    new Map(
      rows.map(
        (row) => [row.conversation.externalId, row.conversation] as const
      )
    ),
    sameApartFromActivity
  );
  const members = useGrowingMap(
    membersById(
      data.sidebar.data?.members ?? NO_MEMBERS,
      data.messages.data?.members ?? NO_MEMBERS,
      data.thread.data?.members ?? NO_MEMBERS
    )
  );
  const emoji = useMemo(() => emojiSet(data.emoji), [data.emoji]);
  const orgs = data.sidebar.data?.orgs;
  return useMemo(
    () =>
      directoryOf({
        connectable: data.connectable,
        connection,
        conversations,
        emoji,
        members,
        now,
        orgs,
        withFiles,
      }),
    [
      data.connectable,
      connection,
      conversations,
      emoji,
      members,
      now,
      orgs,
      withFiles,
    ]
  );
}
