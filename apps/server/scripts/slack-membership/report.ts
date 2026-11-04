import type { SlackSidebarSnapshot } from "@avazal/schema/chat-sidebar-sections";
import type { SlackChannel } from "./slack-reads";
import type { StoredMembership } from "./stored";

export const AVAZAL_SHOWN = [
  "armature-autumn",
  "autumn-answeringagent",
  "autumn-bloom",
  "autumn-cased",
  "autumn-chonkie",
];

export const SLACK_SHOWN = [
  "agent-autumn-resend",
  "autumn-activepieces",
  "autumn-appstack",
  "autumn-archil",
  "autumn-athena",
  "autumn-blitz",
  "autumn-blueberry",
  "autumn-browser-use",
  "autumn-capy",
  "activepieces",
  "appstack",
];

const MOST_UNREAD_ROWS = 10;

export interface Sources {
  readonly directory: readonly SlackChannel[];
  readonly memberOf: readonly SlackChannel[];
  readonly snapshot: SlackSidebarSnapshot | null;
  readonly stored: readonly StoredMembership[];
}

const isJoinedRow = (row: StoredMembership) =>
  row.leftAt === null && !row.preview;

export const namesById = (sources: Sources) =>
  new Map(
    [...sources.directory, ...sources.memberOf].map(
      (channel) => [channel.id, channel.name ?? ""] as const
    )
  );

export const unreadExternalRows = (sources: Sources) =>
  sources.stored
    .filter(
      (row) => isJoinedRow(row) && row.shared !== "none" && row.unread > 0
    )
    .toSorted((left, right) => right.unread - left.unread);

export const churn = (sources: Sources) => {
  const listed = new Set(sources.memberOf.map((channel) => channel.id));
  const joined = sources.stored.filter(
    (row) =>
      isJoinedRow(row) && (row.kind === "channel" || row.kind === "private")
  );
  const joinedIds = new Set(joined.map((row) => row.externalId));
  return {
    joinedNotListed: joined
      .filter((row) => !listed.has(row.externalId))
      .map((row) => row.externalId),
    listedNotJoined: [...listed].filter((id) => !joinedIds.has(id)),
  };
};

export const targetIds = (sources: Sources, names: readonly string[]) => {
  const byName = new Map(
    [...namesById(sources)].map(([id, name]) => [name, id] as const)
  );
  const named = names.flatMap((name) => byName.get(name) ?? []);
  const unread = unreadExternalRows(sources)
    .slice(0, MOST_UNREAD_ROWS)
    .map((row) => row.externalId);
  const { joinedNotListed } = churn(sources);
  return {
    ids: [...new Set([...named, ...unread, ...joinedNotListed])],
    missingNames: names.filter((name) => !byName.has(name)),
  };
};

export const sectionOf = (snapshot: SlackSidebarSnapshot | null, id: string) =>
  snapshot?.sections
    .filter((section) => section.conversationIds.some((entry) => entry === id))
    .map((section) => `${section.type}:${section.name ?? ""}`)
    .join(",") || null;

const flags = (channel: SlackChannel | null | undefined) =>
  channel === null || channel === undefined
    ? null
    : {
        member: channel.is_member ?? null,
        open: channel.is_open ?? null,
        ext: channel.is_ext_shared ?? null,
        pendingExt: channel.is_pending_ext_shared ?? null,
        orgShared: channel.is_org_shared ?? null,
        archived: channel.is_archived ?? null,
        frozen: channel.is_frozen ?? null,
        private: channel.is_private ?? null,
        lastRead: channel.last_read ?? null,
        host: channel.conversation_host_id ?? null,
        context: channel.context_team_id ?? null,
        connected: channel.connected_team_ids?.length ?? null,
        pendingConnected: channel.pending_connected_team_ids?.length ?? null,
      };

export const channelLine = (input: {
  readonly id: string;
  readonly info: SlackChannel | string | null;
  readonly roster: boolean | string;
  readonly sources: Sources;
}) => {
  const { id, info, roster, sources } = input;
  const stored = sources.stored.find((row) => row.externalId === id);
  return {
    id,
    name: namesById(sources).get(id) ?? null,
    avazal:
      stored === undefined
        ? null
        : {
            joined: isJoinedRow(stored),
            leftAt: stored.leftAt?.toISOString() ?? null,
            preview: stored.preview,
            closed: stored.closed,
            muted: stored.muted,
            shared: stored.shared,
            archived: stored.archived,
            lastReadAt: stored.lastReadAt?.toISOString() ?? null,
            latestMessageAt: stored.latestMessageAt?.toISOString() ?? null,
            unread: stored.unread,
            othersJoined: stored.othersJoined,
          },
    usersConversations: flags(
      sources.memberOf.find((channel) => channel.id === id)
    ),
    conversationsList: flags(
      sources.directory.find((channel) => channel.id === id)
    ),
    conversationsInfo: typeof info === "string" ? info : flags(info),
    rosterHasSelf: roster,
    slackSection: sectionOf(sources.snapshot, id),
  };
};
