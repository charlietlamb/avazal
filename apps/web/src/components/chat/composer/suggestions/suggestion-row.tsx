import type { ComponentType } from "react";
import type { Suggestion } from "@/chat/composer/mentions/autocomplete";
import { BroadcastSuggestion } from "@/components/chat/composer/suggestions/broadcast-suggestion";
import { ChannelSuggestion } from "@/components/chat/composer/suggestions/channel-suggestion";
import { CommandSuggestion } from "@/components/chat/composer/suggestions/command-suggestion";
import { EmojiSuggestion } from "@/components/chat/composer/suggestions/emoji-suggestion";
import { GroupSuggestion } from "@/components/chat/composer/suggestions/group-suggestion";
import { MemberSuggestion } from "@/components/chat/composer/suggestions/member-suggestion";
import { ObjectSuggestion } from "@/components/chat/composer/suggestions/object-suggestion";
import { RunSuggestion } from "@/components/chat/composer/suggestions/run-suggestion";

type Kind = Suggestion["kind"];

export interface SuggestionProps<K extends Kind> {
  readonly query: string;
  readonly suggestion: Extract<Suggestion, { readonly kind: K }>;
}

const ROW: { readonly [K in Kind]: ComponentType<SuggestionProps<K>> } = {
  broadcast: BroadcastSuggestion,
  channel: ChannelSuggestion,
  command: CommandSuggestion,
  emoji: EmojiSuggestion,
  group: GroupSuggestion,
  member: MemberSuggestion,
  object: ObjectSuggestion,
  run: RunSuggestion,
};

export function SuggestionRow({
  query,
  suggestion,
}: {
  readonly query: string;
  readonly suggestion: Suggestion;
}) {
  const View = ROW[suggestion.kind] as ComponentType<SuggestionProps<Kind>>;
  return <View query={query} suggestion={suggestion} />;
}
