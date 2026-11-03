import type { Conversation } from "@avazal/schema/chat";
import { useMemo } from "react";
import { memberName } from "@/chat/chat-directory";
import {
  broadcastSuggestions,
  channelSuggestions,
  emojiSuggestions,
  groupSuggestions,
  memberSuggestions,
  objectSuggestions,
  type Suggestion,
} from "@/chat/composer/autocomplete";
import type { Autocomplete } from "@/chat/composer/composer-state";
import {
  type TokenLabels,
  tokenIncludes,
} from "@/chat/composer/composer-tokens";
import { orderSuggestions } from "@/chat/composer/suggestion-groups";
import { emojiGlyph } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  usePeople,
  useUsergroups,
} from "@/components/chat/directory/use-directory-data";
import { useObjectSearch } from "@/search/use-object-search";

const MENTION_CHANNELS = 3;
const MENTION_OBJECTS = 8;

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

export function useComposerSuggestions(
  autocomplete: Autocomplete | null,
  conversation: Conversation
): readonly Suggestion[] {
  const { conversations, emoji, members } = useChatDirectory();
  const groups = useUsergroups().data?.usergroups ?? [];
  const people = usePeople("").data;
  const mentioning = autocomplete?.trigger === "@";
  const query = autocomplete?.query ?? "";
  const objects = useObjectSearch(query, MENTION_OBJECTS, mentioning);
  switch (autocomplete?.trigger) {
    case "@":
      return orderSuggestions([
        ...memberSuggestions(people ?? [...members.values()], query),
        ...groupSuggestions(groups, query),
        ...channelSuggestions(conversations.values(), query, MENTION_CHANNELS),
        ...objectSuggestions(objects),
        ...broadcastSuggestions(query, conversation),
      ]);
    case "#":
      return channelSuggestions(conversations.values(), query);
    case ":":
      return emojiSuggestions(query, emoji);
    default:
      return [];
  }
}
