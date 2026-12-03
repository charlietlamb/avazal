import type { RunView } from "@avazal/schema/agents/runs/run";
import type {
  ChatOrg,
  Conversation,
  Member,
  Usergroup,
} from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { BroadcastRange } from "@avazal/schema/chat/messages/rich-text";
import type { SlackCommand } from "@avazal/schema/desktop/slack/slack-command-requests";
import { rankBy } from "@avazal/schema/match";
import type { PaneSummary } from "@avazal/schema/refs/object-summary";
import { runUrl } from "@avazal/schema/refs/parsers/avazal";
import { plainSpaces } from "@/chat/composer/editor/chars";
import type { ComposerToken } from "@/chat/composer/editor/composer-tokens";
import { isExternal } from "@/chat/directory/people-filters";
import { type EmojiSet, standardEmojiNames } from "@/chat/emoji/emoji";
import { objectKind } from "@/objects/object-kinds";

const TRIGGERS = ["@", "#", ":", "/"] as const;
export type Trigger = (typeof TRIGGERS)[number];

export interface TriggerMatch {
  readonly query: string;
  readonly start: number;
  readonly trigger: Trigger;
}

const TRIGGER = /(?:^|[\s(])([@#:])([\w.'+-]*)$/;
const COMMAND_TRIGGER = /^(\/)([\w-]*)$/;
const SPACED_MENTION = /(?:^|[\s(])(@)((?:[\w.'+-]+ ){1,3}[\w.'+-]*)$/;
const MIN_EMOJI_QUERY = 2;
const LIMIT = 8;

const isTrigger = (value: string | undefined): value is Trigger =>
  TRIGGERS.some((trigger) => trigger === value);

export const findTrigger = (
  textBeforeCaret: string,
  minEmojiQuery = MIN_EMOJI_QUERY
): TriggerMatch | null => {
  const text = plainSpaces(textBeforeCaret);
  const match =
    COMMAND_TRIGGER.exec(text) ??
    TRIGGER.exec(text) ??
    SPACED_MENTION.exec(text);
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

export const isCurrentTrigger = (
  textBeforeCaret: string | null,
  expected: TriggerMatch
): boolean => {
  const current =
    textBeforeCaret === null ? null : findTrigger(textBeforeCaret);
  return (
    current !== null &&
    current.trigger === expected.trigger &&
    current.start === expected.start &&
    current.query === expected.query
  );
};

export const lapsedMention = (
  match: { readonly query: string } | null,
  suggestionCount: number
) => match !== null && suggestionCount === 0 && match.query.includes(" ");

export type Suggestion =
  | {
      readonly kind: "member";
      readonly member: Member;
      readonly outside: boolean;
    }
  | { readonly kind: "group"; readonly group: Usergroup }
  | { readonly kind: "broadcast"; readonly range: BroadcastRange }
  | { readonly kind: "channel"; readonly conversation: Conversation }
  | { readonly kind: "emoji"; readonly custom: boolean; readonly name: string }
  | { readonly kind: "object"; readonly summary: PaneSummary }
  | { readonly kind: "run"; readonly run: RunView }
  | { readonly kind: "command"; readonly command: SlackCommand };

export type TokenSuggestion = Exclude<Suggestion, { readonly kind: "command" }>;

export const broadcastRanges = (
  conversation: Conversation
): readonly BroadcastRange[] => {
  if (conversation.kind !== "channel" && conversation.kind !== "private") {
    return [];
  }
  return conversation.isGeneral === true
    ? ["here", "channel", "everyone"]
    : ["here", "channel"];
};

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

export const isChannel = (conversation: Conversation) =>
  (conversation.kind === "channel" || conversation.kind === "private") &&
  !conversation.archived;

export const channelSuggestions = (
  conversations: Iterable<Conversation>,
  query: string,
  limit = LIMIT
): readonly Extract<Suggestion, { readonly kind: "channel" }>[] =>
  rankBy(
    [...conversations].filter(isChannel),
    (conversation) => conversation.name ?? "",
    query
  )
    .slice(0, limit)
    .map((conversation) => ({ kind: "channel", conversation }));

export const emojiSuggestions = (
  query: string,
  custom: EmojiSet
): readonly TokenSuggestion[] => {
  const names = [...new Set([...standardEmojiNames(), ...custom.keys()])];
  return rankBy(names, (name) => name, query)
    .slice(0, 25)
    .map((name) => ({ kind: "emoji", name, custom: custom.has(name) }));
};

export const commandSuggestions = (
  commands: readonly SlackCommand[],
  query: string
): readonly Suggestion[] =>
  rankBy(commands, (command) => command.name.slice(1), query)
    .slice(0, LIMIT)
    .map((command) => ({ kind: "command", command }));

export const suggestionToken = (suggestion: TokenSuggestion): ComposerToken => {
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
    case "command":
      return `command:${suggestion.command.name}`;
    default:
      return `emoji:${suggestion.name}`;
  }
};
