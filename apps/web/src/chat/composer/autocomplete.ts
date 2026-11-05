import type {
  ChatOrg,
  Conversation,
  Member,
  Usergroup,
} from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import type { BroadcastRange } from "@avazal/schema/chat-rich-text";
import { rankBy } from "@avazal/schema/match";
import {
  isPaneSummary,
  type ObjectSummary,
  type PaneSummary,
} from "@avazal/schema/refs/object-summary";
import { plainSpaces } from "@/chat/composer/chars";
import type { ComposerToken } from "@/chat/composer/composer-tokens";
import { type EmojiSet, standardEmojiNames } from "@/chat/emoji";
import { isExternal } from "@/chat/people-filters";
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
  | { readonly kind: "object"; readonly summary: PaneSummary };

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
    if (inConversation.has(member.externalId)) {
      return 0;
    }
    return isExternal(member, orgs) ? 2 : 1;
  };

export const memberSuggestions = (
  members: readonly Member[],
  query: string,
  priority: MemberPriority = () => 0
): readonly Suggestion[] =>
  rankBy(
    members.filter((member) => !member.deleted),
    (member) => member.displayName || member.name,
    query
  )
    .toSorted((left, right) => priority(left) - priority(right))
    .slice(0, LIMIT)
    .map((member) => ({ kind: "member", member }));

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
    default:
      return `emoji:${suggestion.name}`;
  }
};
