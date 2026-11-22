import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { SlackCommand } from "@avazal/schema/desktop/slack/slack-command-requests";
import { isPaneSummary } from "@avazal/schema/refs/object-summary";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { runsQuery } from "@/agents/agents-queries";
import { slackCommandsQuery } from "@/chat/channels/slack-query";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import type { Autocomplete } from "@/chat/composer/editor/composer-state";
import {
  type TokenLabels,
  tokenIncludes,
} from "@/chat/composer/editor/composer-tokens";
import {
  broadcastRanges,
  channelSuggestions,
  commandSuggestions,
  emojiSuggestions,
  type MemberPriority,
  mentionPriority,
  type Suggestion,
} from "@/chat/composer/mentions/autocomplete";
import { mentionCandidates } from "@/chat/composer/mentions/mention-candidates";
import { rankMentions } from "@/chat/composer/mentions/mention-rank";
import {
  type Mentionable,
  type PastePiece,
  pasteMentions,
} from "@/chat/composer/mentions/paste-mentions";
import { useMentionSignals } from "@/chat/composer/mentions/use-mention-signals";
import { memberName } from "@/chat/directory/chat-directory";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { usePeople, useUsergroups } from "@/chat/directory/use-directory-data";
import { emojiGlyph } from "@/chat/emoji/emoji";
import {
  surfaceKinds,
  withSurfaceCommands,
} from "@/chat/surfaces/surface-command";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useObjectSearch } from "@/search/use-object-search";

const MENTION_OBJECTS = 8;
const MIN_OBJECT_QUERY = 2;
const NO_MEMBERS: readonly Member[] = [];
const NO_RUNS: readonly RunView[] = [];
const NO_COMMANDS: readonly SlackCommand[] = [];

const distinctMembers = (members: Iterable<Member>) => [
  ...new Map(
    [...members].map((member) => [member.externalId, member])
  ).values(),
];

export function useTokenLabels(): {
  readonly labels: TokenLabels;
  readonly version: string;
} {
  const { conversations, emoji, me, members } = useChatDirectory();
  const emojiVersion = useMemo(
    () => JSON.stringify([...emoji.values()]),
    [emoji]
  );
  const groups = useUsergroups().data?.usergroups ?? [];
  const groupWithId = (groupId: string) =>
    groups.find((group) => group.externalId === groupId);
  return {
    labels: {
      member: (memberId) => memberName(members, memberId),
      channel: (externalId) => conversations.get(externalId)?.name ?? "channel",
      emoji: (name) => emojiGlyph(name, emoji),
      group: (groupId) => groupWithId(groupId)?.handle ?? "group",
      mine: (token) => tokenIncludes(token, me, groupWithId),
    },
    version: `${me}:${members.size}:${conversations.size}:${groups.length}:${emojiVersion}`,
  };
}

function useMentionDirectory(conversation: Conversation) {
  const { members, orgs } = useChatDirectory();
  const backend = useDirectoryBackend();
  const groups = useUsergroups().data?.usergroups ?? [];
  const people = usePeople("").data;
  const listed =
    useQuery(
      conversationMembersQuery(
        backend,
        conversation.workspaceId,
        conversation.id
      )
    ).data?.members ?? NO_MEMBERS;
  return {
    groups,
    listed,
    people: distinctMembers([...listed, ...(people ?? members.values())]),
    priority: mentionPriority(
      new Set(listed.map((member) => member.externalId)),
      orgs
    ),
  };
}

const memberMentionables = (
  people: readonly Member[],
  priority: MemberPriority
): readonly Mentionable[] =>
  people
    .filter((member) => !member.deleted)
    .flatMap((member) =>
      [...new Set([member.displayName, member.name])]
        .filter((label): label is string => Boolean(label))
        .map((label) => ({
          label,
          priority: priority(member),
          token: { _tag: "MemberMention", memberId: member.externalId },
        }))
    );

export function usePasteMentions(
  conversation: Conversation
): (text: string) => readonly PastePiece[] {
  const { groups, people, priority } = useMentionDirectory(conversation);
  return (text) =>
    pasteMentions(text, [
      ...memberMentionables(people, priority),
      ...groups
        .filter((group) => !group.disabled)
        .map((group) => ({
          label: group.handle,
          priority: 0,
          token: { _tag: "GroupMention", groupId: group.externalId } as const,
        })),
      ...broadcastRanges(conversation).map((range) => ({
        label: range,
        priority: 0,
        token: { _tag: "Broadcast", range } as const,
      })),
    ]);
}

export function useComposerSuggestions(
  autocomplete: Autocomplete | null,
  conversation: Conversation,
  rootId: ExternalId | null
): readonly Suggestion[] {
  const { capabilities, conversations, emoji } = useChatDirectory();
  const { groups, listed, people } = useMentionDirectory(conversation);
  const mentioning = autocomplete?.trigger === "@";
  const query = autocomplete?.query ?? "";
  const objects = useObjectSearch(
    query,
    MENTION_OBJECTS,
    mentioning && query.trim().length >= MIN_OBJECT_QUERY
  );
  const runs =
    useQuery({ ...runsQuery(), enabled: mentioning }).data ?? NO_RUNS;
  const signals = useMentionSignals(conversation, listed, rootId, mentioning);
  const commands = withSurfaceCommands(
    useQuery({
      ...slackCommandsQuery(useSlackSession()),
      enabled: autocomplete?.trigger === "/",
    }).data ?? NO_COMMANDS,
    surfaceKinds(capabilities, rootId)
  );
  switch (autocomplete?.trigger) {
    case "@":
      return rankMentions(
        mentionCandidates(
          {
            broadcasts: broadcastRanges(conversation),
            channels: conversations.values(),
            groups,
            members: people,
            objects: objects.filter(isPaneSummary),
            runs,
          },
          signals
        ),
        query
      );
    case "#":
      return channelSuggestions(conversations.values(), query);
    case ":":
      return emojiSuggestions(query, emoji);
    case "/":
      return commandSuggestions(commands, query);
    default:
      return [];
  }
}
