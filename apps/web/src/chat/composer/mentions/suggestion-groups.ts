import type { Suggestion } from "@/chat/composer/mentions/autocomplete";

type SuggestionKind = Suggestion["kind"];

const ORDER: readonly SuggestionKind[] = [
  "member",
  "group",
  "channel",
  "object",
  "run",
  "emoji",
  "broadcast",
];

const LABEL: Readonly<Record<SuggestionKind, string | null>> = {
  member: "People",
  group: "Groups",
  channel: "Channels",
  object: "Email, events and files",
  run: "Agent runs",
  emoji: "Emoji",
  broadcast: null,
};

interface SuggestionEntry {
  readonly index: number;
  readonly suggestion: Suggestion;
}

export interface SuggestionGroup {
  readonly entries: readonly SuggestionEntry[];
  readonly kind: SuggestionKind;
  readonly label: string | null;
}

export const orderSuggestions = (
  suggestions: readonly Suggestion[]
): readonly Suggestion[] =>
  ORDER.flatMap((kind) =>
    suggestions.filter((suggestion) => suggestion.kind === kind)
  );

export const suggestionGroups = (
  suggestions: readonly Suggestion[]
): readonly SuggestionGroup[] => {
  const groups: SuggestionGroup[] = [];
  suggestions.forEach((suggestion, index) => {
    const last = groups.at(-1);
    const entry = { index, suggestion };
    if (last?.kind === suggestion.kind) {
      groups[groups.length - 1] = {
        ...last,
        entries: [...last.entries, entry],
      };
      return;
    }
    groups.push({
      kind: suggestion.kind,
      label: LABEL[suggestion.kind],
      entries: [entry],
    });
  });
  return groups;
};
