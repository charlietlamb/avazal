import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Conversation, Member, Usergroup } from "@avazal/schema/chat/chat";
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
import {
  type Candidate,
  memberCandidates,
  otherCandidates,
} from "@/chat/composer/mentions/mention-candidates";
import { rankMentions } from "@/chat/composer/mentions/mention-rank";
import {
  type Mentionable,
  mentionMatcher,
  type PastePiece,
} from "@/chat/composer/mentions/paste-mentions";
import { useMentionSignals } from "@/chat/composer/mentions/use-mention-signals";
import { memberName } from "@/chat/directory/chat-directory";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import {
  conversationMembersQuery,
  peopleDirectoryQuery,
} from "@/chat/directory/directory-queries";
import { useUsergroups } from "@/chat/directory/use-directory-data";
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
const NO_GROUPS: readonly Usergroup[] = [];
const NO_RUNS: readonly RunView[] = [];
const NO_COMMANDS: readonly SlackCommand[] = [];
const NO_CANDIDATES: readonly Candidate[] = [];

const distinctMembers = (members: Iterable<Member>) => [
  ...new Map(
    [...members].map((member) => [member.externalId, member])
  ).values(),
];

export function useTokenLabels(people: readonly Member[]): {
  readonly labels: TokenLabels;
  readonly version: string;
} {
  const { conversations, emoji, me, members } = useChatDirectory();
  const directory = useMemo(
    () => new Map(people.map((member) => [member.externalId, member])),
    [people]
  );
  const emojiVersion = useMemo(
    () => JSON.stringify([...emoji.values()]),
    [emoji]
  );
  const groups = useUsergroups().data?.usergroups ?? [];
  const groupWithId = (groupId: string) =>
    groups.find((group) => group.externalId === groupId);
  return {
    labels: {
      member: (memberId) =>
        memberName(members.has(memberId) ? members : directory, memberId),
      channel: (externalId) => conversations.get(externalId)?.name ?? "channel",
      emoji: (name) => emojiGlyph(name, emoji),
      group: (groupId) => groupWithId(groupId)?.handle ?? "group",
      mine: (token) => tokenIncludes(token, me, groupWithId),
    },
    version: `${me}:${members.size}:${directory.size}:${conversations.size}:${groups.length}:${emojiVersion}`,
  };
}

export type MentionDirectory = ReturnType<typeof useMentionDirectory>;

export function useMentionDirectory(conversation: Conversation) {
  const { members, orgs, workspaceId } = useChatDirectory();
  const backend = useDirectoryBackend();
  const groups = useUsergroups().data?.usergroups ?? NO_GROUPS;
  const directory = useQuery(peopleDirectoryQuery(backend, workspaceId)).data;
  const listed =
    useQuery(
      conversationMembersQuery(
        backend,
        conversation.workspaceId,
        conversation.id
      )
    ).data?.members ?? NO_MEMBERS;
  const people = useMemo(
    () => distinctMembers([...listed, ...(directory ?? members.values())]),
    [listed, directory, members]
  );
  const priority = useMemo(
    () =>
      mentionPriority(new Set(listed.map((member) => member.externalId)), orgs),
    [listed, orgs]
  );
  return { groups, listed, people, priority };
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

export function pasteMentionsFor(
  conversation: Conversation,
  { groups, people, priority }: MentionDirectory
): (text: string) => readonly PastePiece[] {
  let matcher: ((text: string) => readonly PastePiece[]) | null = null;
  return (text) => {
    matcher ??= mentionMatcher([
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
    return matcher(text);
  };
}

export function useComposerSuggestions(
  autocomplete: Autocomplete | null,
  conversation: Conversation,
  rootId: ExternalId | null,
  { groups, listed, people }: MentionDirectory
): readonly Suggestion[] {
  const { capabilities, conversations, emoji } = useChatDirectory();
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
  const memberPool = useMemo(
    () => (mentioning ? memberCandidates(people, signals) : NO_CANDIDATES),
    [mentioning, people, signals]
  );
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
        [
          ...memberPool,
          ...otherCandidates(
            {
              broadcasts: broadcastRanges(conversation),
              channels: conversations.values(),
              groups,
              objects: objects.filter(isPaneSummary),
              runs,
            },
            signals
          ),
        ],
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
