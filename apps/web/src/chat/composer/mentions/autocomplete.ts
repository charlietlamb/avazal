import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  ChatOrg,
  Conversation,
  Member,
  Usergroup,
} from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { BroadcastRange } from "@avazal/schema/chat/messages/rich-text";
import { labelRank, rankBy } from "@avazal/schema/match";
import {
  isPaneSummary,
  type ObjectSummary,
  type PaneSummary,
} from "@avazal/schema/refs/object-summary";
import { runUrl } from "@avazal/schema/refs/parsers/avazal";
import { plainSpaces } from "@/chat/composer/editor/chars";
import type { ComposerToken } from "@/chat/composer/editor/composer-tokens";
import { isExternal } from "@/chat/directory/people-filters";
import { type EmojiSet, standardEmojiNames } from "@/chat/emoji/emoji";
import { objectKind } from "@/objects/object-kinds";

const TRIGGERS = ["@", "#", ":"] as const;
export type Trigger = (typeof TRIGGERS)[number];

export interface TriggerMatch {
  readonly query: string;
  readonly start: number;
  readonly trigger: Trigger;
}

const TRIGGER = /(?:^|[\s(])([@#:])([\w.'+-]*)$/;
const SPACED_MENTION = /(?:^|[\s(])(@)((?:[\w.'+-]+ ){1,3}[\w.'+-]*)$/;
const MIN_EMOJI_QUERY = 2;
const LIMIT = 8;
const GROUP_LIMIT = 3;
const RECENT_RUNS = 3;
const RUN_LIMIT = 5;

const isTrigger = (value: string | undefined): value is Trigger =>
  TRIGGERS.some((trigger) => trigger === value);

export const findTrigger = (
  textBeforeCaret: string,
  minEmojiQuery = MIN_EMOJI_QUERY
): TriggerMatch | null => {
  const text = plainSpaces(textBeforeCaret);
  const match = TRIGGER.exec(text) ?? SPACED_MENTION.exec(text);
  const trigger = match?.[1];
  const query = match?.[2] ?? "";
  if (!isTrigger(trigger)) {
    return null;
  }
  if (trigger === ":" && query.length < minEmojiQuery) {
    return null;
  }
  return {
    trigger,
    query,
    start: textBeforeCaret.length - query.length - 1,
  };
};

export const lapsedMention = (
  match: { readonly query: string } | null,
  suggestionCount: number
) => match !== null && suggestionCount === 0 && match.query.includes(" ");

export type Suggestion =
  | { readonly kind: "member"; readonly member: Member }
  | { readonly kind: "group"; readonly group: Usergroup }
  | { readonly kind: "broadcast"; readonly range: BroadcastRange }
  | { readonly kind: "channel"; readonly conversation: Conversation }
  | { readonly kind: "emoji"; readonly custom: boolean; readonly name: string }
  | { readonly kind: "object"; readonly summary: PaneSummary }
  | { readonly kind: "run"; readonly run: RunView };

const BROADCASTS: readonly BroadcastRange[] = ["here", "channel", "everyone"];

export const broadcastRanges = (
  conversation: Conversation
): readonly BroadcastRange[] =>
  conversation.kind === "channel" || conversation.kind === "private"
    ? BROADCASTS
    : [];

export const broadcastSuggestions = (
  query: string,
  conversation: Conversation
): readonly Suggestion[] =>
  broadcastRanges(conversation)
    .filter((range) => range === query.toLowerCase())
    .map((range) => ({ kind: "broadcast", range }));

export type MemberPriority = (member: Member) => number;

export const mentionPriority =
  (
    inConversation: ReadonlySet<ExternalId>,
    orgs: readonly ChatOrg[]
  ): MemberPriority =>
  (member) => {
    const person = member.kind === "person";
    if (inConversation.has(member.externalId)) {
      return person ? 0 : 1;
    }
    if (!person) {
      return 3;
    }
    return isExternal(member, orgs) ? 4 : 2;
  };

interface MemberMatch {
  readonly label: string;
  readonly member: Member;
  readonly rank: number;
  readonly strength: number;
}

const memberLabels = (member: Member) =>
  [...new Set([member.name, member.displayName])].filter(
    (label): label is string => Boolean(label)
  );

const matchStrength = (label: string, needle: string, rank: number) => {
  if (label.toLowerCase() === needle) {
    return 2;
  }
  return rank > 1 ? 1 : 0;
};

const memberMatch = (member: Member, query: string): MemberMatch | null => {
  const needle = query.trim().toLowerCase();
  const matches = memberLabels(member)
    .map((label) => {
      const rank = labelRank(label, query);
      return {
        label,
        member,
        rank,
        strength: matchStrength(label, needle, rank),
      };
    })
    .filter(({ rank }) => rank > 0)
    .toSorted(
      (left, right) => right.strength - left.strength || right.rank - left.rank
    );
  return matches.at(0) ?? null;
};

export const memberSuggestions = (
  members: readonly Member[],
  query: string,
  priority: MemberPriority = () => 0
): readonly Suggestion[] =>
  members
    .filter((member) => !member.deleted)
    .flatMap((member) => {
      if (query.trim() === "") {
        return [{ label: "", member, rank: 0, strength: 0 }];
      }
      return memberMatch(member, query) ?? [];
    })
    .toSorted(
      (left, right) =>
        right.strength - left.strength ||
        priority(left.member) - priority(right.member) ||
        right.rank - left.rank ||
        left.label.length - right.label.length
    )
    .slice(0, LIMIT)
    .map(({ member }) => ({ kind: "member", member }));

export const groupSuggestions = (
  groups: readonly Usergroup[],
  query: string
): readonly Suggestion[] =>
  rankBy(
    groups.filter((group) => !group.disabled),
    (group) => group.handle,
    query
  )
    .slice(0, GROUP_LIMIT)
    .map((group) => ({ kind: "group", group }));

export const channelSuggestions = (
  conversations: Iterable<Conversation>,
  query: string,
  limit = LIMIT
): readonly Suggestion[] =>
  rankBy(
    [...conversations].filter(
      (conversation) =>
        (conversation.kind === "channel" || conversation.kind === "private") &&
        !conversation.archived
    ),
    (conversation) => conversation.name ?? "",
    query
  )
    .slice(0, limit)
    .map((conversation) => ({ kind: "channel", conversation }));

export const emojiSuggestions = (
  query: string,
  custom: EmojiSet
): readonly Suggestion[] => {
  const names = [...new Set([...standardEmojiNames(), ...custom.keys()])];
  return rankBy(names, (name) => name, query)
    .slice(0, 25)
    .map((name) => ({ kind: "emoji", name, custom: custom.has(name) }));
};

export const objectSuggestions = (
  summaries: readonly ObjectSummary[]
): readonly Suggestion[] =>
  summaries
    .filter(isPaneSummary)
    .slice(0, LIMIT)
    .map((summary) => ({ kind: "object", summary }));

export const runSuggestions = (
  runs: readonly RunView[],
  query: string
): readonly Suggestion[] =>
  (query.trim() === ""
    ? runs.slice(0, RECENT_RUNS)
    : rankBy(runs, ({ title }) => title, query).slice(0, RUN_LIMIT)
  ).map((run) => ({ kind: "run", run }));

export const suggestionToken = (suggestion: Suggestion): ComposerToken => {
  switch (suggestion.kind) {
    case "member":
      return { _tag: "MemberMention", memberId: suggestion.member.externalId };
    case "group":
      return { _tag: "GroupMention", groupId: suggestion.group.externalId };
    case "broadcast":
      return { _tag: "Broadcast", range: suggestion.range };
    case "channel":
      return {
        _tag: "ConversationMention",
        conversationExternalId: suggestion.conversation.externalId,
      };
    case "object":
      return {
        _tag: "Link",
        url: suggestion.summary.url,
        text: objectKind(suggestion.summary).label(suggestion.summary),
      };
    case "run":
      return {
        _tag: "Link",
        url: runUrl(suggestion.run.id),
        text: suggestion.run.title,
      };
    default:
      return { _tag: "Emoji", name: suggestion.name };
  }
};

export const suggestionKey = (suggestion: Suggestion) => {
  switch (suggestion.kind) {
    case "member":
      return `member:${suggestion.member.externalId}`;
    case "group":
      return `group:${suggestion.group.externalId}`;
    case "broadcast":
      return `broadcast:${suggestion.range}`;
    case "channel":
      return `channel:${suggestion.conversation.externalId}`;
    case "object":
      return `object:${suggestion.summary.id}`;
    case "run":
      return `run:${suggestion.run.id}`;
    default:
      return `emoji:${suggestion.name}`;
  }
};
